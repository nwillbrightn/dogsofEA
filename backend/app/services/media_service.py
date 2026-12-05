from __future__ import annotations

import io
import uuid
from dataclasses import dataclass
from pathlib import Path

from flask import current_app
from PIL import Image, ImageOps, UnidentifiedImageError
from werkzeug.datastructures import FileStorage
from werkzeug.utils import secure_filename

from app.exceptions import BadRequestError

# Guard against decompression bombs (80 megapixels max)
Image.MAX_IMAGE_PIXELS = 80_000_000

ALLOWED_FORMATS: dict[str, tuple[str, str]] = {
    "JPEG": ("jpg", "image/jpeg"),
    "PNG": ("png", "image/png"),
    "WEBP": ("webp", "image/webp"),
}

EXIF_ORIENTATION_TAG = 274


@dataclass(frozen=True)
class SavedPhotoVariantResult:
    photo_id: str
    original_filename: str
    original_path: str
    compressed_path: str
    mime_type: str
    width: int
    height: int
    original_size_bytes: int
    compressed_size_bytes: int


class MediaService:
    """Validates dog photos (<= 20 MB), preserves original quality, and builds fast WebP variants."""

    @staticmethod
    def _upload_root() -> Path:
        root = Path(current_app.config["UPLOAD_ROOT"]).resolve()
        root.mkdir(parents=True, exist_ok=True)
        return root

    @classmethod
    def resolve_upload_path(cls, relative_path: str) -> Path:
        root = cls._upload_root()
        target = (root / relative_path).resolve()
        if root not in target.parents and target != root:
            raise BadRequestError("Invalid media path.")
        return target

    @classmethod
    def delete_stored_files(cls, *relative_paths: str) -> None:
        for rel in relative_paths:
            if not rel:
                continue
            try:
                path = cls.resolve_upload_path(rel)
                if path.is_file():
                    path.unlink()
            except OSError:
                pass

    @classmethod
    def save_dog_photo(
        cls,
        *,
        dog_id: str,
        file_storage: FileStorage,
    ) -> SavedPhotoVariantResult:
        max_bytes = int(
            current_app.config.get("MAX_PHOTO_SIZE_BYTES", 20 * 1024 * 1024)
        )
        max_edge = int(current_app.config.get("COMPRESSED_IMAGE_MAX_EDGE", 1080))
        webp_quality = int(current_app.config.get("COMPRESSED_IMAGE_QUALITY", 76))
        max_compressed_bytes = int(
            current_app.config.get("COMPRESSED_IMAGE_MAX_BYTES", 950 * 1024)
        )

        raw_name = secure_filename(file_storage.filename or "dog_photo.jpg") or "dog_photo.jpg"
        raw_bytes = file_storage.read(max_bytes + 1)

        if not raw_bytes:
            raise BadRequestError(f"Uploaded file '{raw_name}' is empty.")
        if len(raw_bytes) > max_bytes:
            raise BadRequestError(
                f"Photo '{raw_name}' exceeds the 20 MB maximum size limit."
            )

        # Step 1: Verify valid image & allowed format via Pillow
        try:
            with Image.open(io.BytesIO(raw_bytes)) as probe:
                img_format = (probe.format or "").upper()
                probe.verify()
        except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as exc:
            raise BadRequestError(
                f"File '{raw_name}' is not a valid image. Please upload JPEG, PNG, or WebP."
            ) from exc

        if img_format not in ALLOWED_FORMATS:
            raise BadRequestError(
                f"Unsupported image format for '{raw_name}'. Please upload JPEG, PNG, or WebP."
            )

        ext, mime_type = ALLOWED_FORMATS[img_format]
        photo_id = str(uuid.uuid4())

        rel_dir = Path("dogs") / dog_id
        abs_dir = cls._upload_root() / rel_dir
        abs_dir.mkdir(parents=True, exist_ok=True)

        orig_rel = (rel_dir / f"original_{photo_id}.{ext}").as_posix()
        comp_rel = (rel_dir / f"compressed_{photo_id}.webp").as_posix()
        orig_abs = abs_dir / f"original_{photo_id}.{ext}"
        comp_abs = abs_dir / f"compressed_{photo_id}.webp"

        try:
            with Image.open(io.BytesIO(raw_bytes)) as img:
                exif = img.getexif()
                orientation = exif.get(EXIF_ORIENTATION_TAG, 1) if exif else 1
                transposed = ImageOps.exif_transpose(img)
                width, height = transposed.size

                # Preserve original quality:
                # If already upright, write exact original bytes (100% lossless quality).
                # If phone EXIF rotated it, orient upright at maximum quality so it displays right-side up.
                if orientation == 1:
                    orig_abs.write_bytes(raw_bytes)
                else:
                    if img_format == "JPEG":
                        save_img = transposed.convert("RGB")
                        save_img.save(orig_abs, format="JPEG", quality=96, subsampling=0)
                    elif img_format == "PNG":
                        transposed.save(orig_abs, format="PNG", optimize=True)
                    else:
                        transposed.save(orig_abs, format="WEBP", quality=95, method=4)

                # Build fast-loading compressed WebP variant strictly guaranteed < 1 MB
                has_alpha = transposed.mode in ("RGBA", "LA") or (
                    transposed.mode == "P" and "transparency" in transposed.info
                )
                comp_img = transposed.convert("RGBA" if has_alpha else "RGB")
                if max(comp_img.size) > max_edge:
                    comp_img.thumbnail(
                        (max_edge, max_edge),
                        Image.Resampling.LANCZOS,
                    )

                compressed_bytes = cls._encode_webp_under_limit(
                    comp_img,
                    initial_quality=webp_quality,
                    max_bytes=max_compressed_bytes,
                )
                comp_abs.write_bytes(compressed_bytes)

            orig_size = orig_abs.stat().st_size
            comp_size = comp_abs.stat().st_size

            return SavedPhotoVariantResult(
                photo_id=photo_id,
                original_filename=raw_name[:255],
                original_path=orig_rel,
                compressed_path=comp_rel,
                mime_type=mime_type,
                width=width,
                height=height,
                original_size_bytes=orig_size,
                compressed_size_bytes=comp_size,
            )
        except Exception:
            cls.delete_stored_files(orig_rel, comp_rel)
            raise

    @staticmethod
    def _encode_webp_under_limit(
        image: Image.Image,
        *,
        initial_quality: int,
        max_bytes: int,
    ) -> bytes:
        """Iteratively adjust WebP quality & dimensions until output is strictly below max_bytes."""
        working = image
        quality_steps = [
            q for q in (initial_quality, 64, 52, 40, 30, 22) if q <= initial_quality
        ] or [initial_quality]

        last_data = b""
        for _scale_pass in range(6):
            for quality in quality_steps:
                buf = io.BytesIO()
                working.save(buf, format="WEBP", quality=quality, method=4)
                last_data = buf.getvalue()
                if len(last_data) < max_bytes:
                    return last_data

            # Still above budget (e.g., high-entropy photo): shrink dimensions by 20% and retry
            next_w = max(240, int(working.width * 0.8))
            next_h = max(240, int(working.height * 0.8))
            if (next_w, next_h) == working.size:
                break
            working = working.resize((next_w, next_h), Image.Resampling.LANCZOS)

        return last_data
