from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from flask import current_app
from werkzeug.datastructures import FileStorage

from app.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.extensions import db
from app.models.dog_detail import DogDetail
from app.models.dog_photo import DogPhoto
from app.models.user import User
from app.repositories import DogRepository
from app.services.media_service import MediaService


class DogService:
    """Business logic for dog registration, photo variants, search, and lifecycle management."""

    @staticmethod
    def _require_owned_dog(*, dog_id: str, actor: User) -> DogDetail:
        dog = DogRepository.get_by_id(dog_id)
        if dog is None:
            raise NotFoundError("Dog record not found.", error_code="dog_not_found")
        if dog.owner_id != actor.id and actor.role != "admin":
            raise ForbiddenError(
                "You can only modify dogs that you registered.",
                error_code="dog_ownership_required",
            )
        return dog

    @staticmethod
    def register_dog(*, owner: User, data: dict[str, Any]) -> dict:
        dog = DogDetail(
            owner_id=owner.id,
            name=data["name"],
            dob=data["dob"],
            description=data["description"],
            vaccines=data["vaccines"],
            meta_data=data["meta_data"],
        )
        DogRepository.add(dog)
        db.session.commit()
        db.session.refresh(dog)
        return dog.to_dict(include_owner=True)

    @staticmethod
    def search_dogs(
        *,
        params: dict[str, Any],
        owner_id: str | None = None,
    ) -> dict:
        items, total = DogRepository.search(
            q=params["q"],
            vaccine=params["vaccine"],
            breed=params["breed"],
            location=params["location"],
            dob=params["dob"],
            dob_from=params["dob_from"],
            dob_to=params["dob_to"],
            unnamed_only=params["unnamed_only"],
            for_sale_only=params["for_sale_only"],
            currency=params["currency"],
            account_type=params["account_type"],
            owner_id=owner_id,
            sort=params["sort"],
            page=params["page"],
            per_page=params["per_page"],
        )

        page = params["page"]
        per_page = params["per_page"]
        total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1

        return {
            "dogs": [dog.to_dict(include_owner=True) for dog in items],
            "pagination": {
                "page": page,
                "per_page": per_page,
                "total": total,
                "total_pages": total_pages,
                "has_next": page < total_pages and total > 0,
                "has_prev": page > 1,
            },
            "filters": {
                "q": params["q"],
                "vaccine": params["vaccine"],
                "breed": params["breed"],
                "location": params["location"],
                "dob": params["dob"],
                "dob_from": params["dob_from"],
                "dob_to": params["dob_to"],
                "unnamed_only": params["unnamed_only"],
                "for_sale_only": params["for_sale_only"],
                "currency": params["currency"],
                "account_type": params["account_type"],
                "sort": params["sort"],
            },
        }

    @staticmethod
    def get_dog(*, dog_id: str) -> dict:
        dog = DogRepository.get_by_id(dog_id)
        if dog is None:
            raise NotFoundError("Dog record not found.", error_code="dog_not_found")
        return dog.to_dict(include_owner=True)

    @classmethod
    def update_dog(cls, *, dog_id: str, actor: User, updates: dict[str, Any]) -> dict:
        dog = cls._require_owned_dog(dog_id=dog_id, actor=actor)
        for field, value in updates.items():
            setattr(dog, field, value)
        db.session.commit()
        return dog.to_dict(include_owner=True)

    @classmethod
    def delete_dog(cls, *, dog_id: str, actor: User) -> None:
        dog = cls._require_owned_dog(dog_id=dog_id, actor=actor)
        DogRepository.soft_delete(dog)
        db.session.commit()

    @classmethod
    def upload_dog_photos(
        cls,
        *,
        dog_id: str,
        actor: User,
        files: list[FileStorage],
        primary_index: int | None = None,
    ) -> dict:
        dog = cls._require_owned_dog(dog_id=dog_id, actor=actor)
        valid_files = [f for f in files if f and (f.filename or "").strip()]
        if not valid_files:
            raise BadRequestError("Please select at least one photo to upload.")

        max_photos = int(current_app.config.get("MAX_DOG_PHOTOS", 4))
        existing_count = len(dog.photos or [])
        if existing_count + len(valid_files) > max_photos:
            remaining = max(0, max_photos - existing_count)
            raise BadRequestError(
                f"Each dog can have at most {max_photos} photos ({remaining} slot(s) remaining)."
            )

        has_primary = any(p.is_primary for p in (dog.photos or []))
        next_order = (
            max((p.sort_order for p in dog.photos), default=-1) + 1
            if dog.photos
            else 0
        )

        saved_paths: list[str] = []
        created_photos: list[DogPhoto] = []

        try:
            if primary_index is not None and 0 <= primary_index < len(valid_files):
                DogRepository.clear_primary_photos(dog.id)
                has_primary = False

            for idx, file_storage in enumerate(valid_files):
                saved = MediaService.save_dog_photo(
                    dog_id=dog.id,
                    file_storage=file_storage,
                )
                saved_paths.extend([saved.original_path, saved.compressed_path])

                make_primary = False
                if primary_index is not None and idx == primary_index:
                    make_primary = True
                    has_primary = True
                elif not has_primary and idx == 0:
                    make_primary = True
                    has_primary = True

                photo = DogPhoto(
                    id=saved.photo_id,
                    dog_id=dog.id,
                    original_filename=saved.original_filename,
                    original_path=saved.original_path,
                    compressed_path=saved.compressed_path,
                    mime_type=saved.mime_type,
                    width=saved.width,
                    height=saved.height,
                    original_size_bytes=saved.original_size_bytes,
                    compressed_size_bytes=saved.compressed_size_bytes,
                    is_primary=make_primary,
                    sort_order=next_order + idx,
                )
                DogRepository.add_photo(photo)
                created_photos.append(photo)

            db.session.commit()
        except Exception:
            db.session.rollback()
            MediaService.delete_stored_files(*saved_paths)
            raise

        refreshed = DogRepository.get_by_id(dog.id)
        return {
            "dog": refreshed.to_dict(include_owner=True) if refreshed else dog.to_dict(include_owner=True),
            "uploaded_photos": [p.to_dict() for p in created_photos],
        }

    @classmethod
    def set_primary_photo(cls, *, dog_id: str, photo_id: str, actor: User) -> dict:
        dog = cls._require_owned_dog(dog_id=dog_id, actor=actor)
        target = next((p for p in (dog.photos or []) if p.id == photo_id), None)
        if target is None:
            raise NotFoundError("Photo not found for this dog.", error_code="photo_not_found")

        DogRepository.clear_primary_photos(dog.id)
        target.is_primary = True
        db.session.commit()

        refreshed = DogRepository.get_by_id(dog.id)
        return refreshed.to_dict(include_owner=True) if refreshed else dog.to_dict(include_owner=True)

    @classmethod
    def delete_dog_photo(cls, *, dog_id: str, photo_id: str, actor: User) -> dict:
        dog = cls._require_owned_dog(dog_id=dog_id, actor=actor)
        target = next((p for p in (dog.photos or []) if p.id == photo_id), None)
        if target is None:
            raise NotFoundError("Photo not found for this dog.", error_code="photo_not_found")

        was_primary = target.is_primary
        paths_to_remove = (target.original_path, target.compressed_path)

        DogRepository.delete_photo(target)
        db.session.flush()

        if was_primary:
            remaining = [p for p in (dog.photos or []) if p.id != photo_id]
            if remaining:
                remaining[0].is_primary = True

        db.session.commit()
        MediaService.delete_stored_files(*paths_to_remove)

        refreshed = DogRepository.get_by_id(dog.id)
        return refreshed.to_dict(include_owner=True) if refreshed else dog.to_dict(include_owner=True)

    @staticmethod
    def resolve_photo_file(*, photo_id: str, variant: str) -> tuple[Path, str]:
        if variant not in {"compressed", "original"}:
            raise NotFoundError("Requested photo variant does not exist.", error_code="invalid_photo_variant")

        photo = DogRepository.get_photo_by_id(photo_id)
        if photo is None or photo.dog is None or photo.dog.deleted_at is not None:
            raise NotFoundError("Photo not found.", error_code="photo_not_found")

        if variant == "compressed":
            file_path = MediaService.resolve_upload_path(photo.compressed_path)
            mime_type = "image/webp"
        else:
            file_path = MediaService.resolve_upload_path(photo.original_path)
            mime_type = photo.mime_type

        if not file_path.is_file():
            raise NotFoundError("Photo file is missing from storage.", error_code="photo_file_missing")

        return file_path, mime_type
