from __future__ import annotations

import uuid

from app.extensions import db
from app.utils.security import format_utc, utc_now


class DogPhoto(db.Model):
    """Stores both full original-quality and fast compressed WebP variants of a dog photo."""

    __tablename__ = "dog_photos"
    __table_args__ = {
        "mysql_engine": "InnoDB",
        "mysql_charset": "utf8mb4",
        "mysql_collate": "utf8mb4_unicode_ci",
        "mysql_row_format": "DYNAMIC",
    }

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    dog_id = db.Column(
        db.String(36),
        db.ForeignKey("dog_details.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    original_filename = db.Column(db.String(255), nullable=False)
    original_path = db.Column(db.String(512), nullable=False)
    compressed_path = db.Column(db.String(512), nullable=False)
    mime_type = db.Column(db.String(64), nullable=False)
    width = db.Column(db.Integer, nullable=True)
    height = db.Column(db.Integer, nullable=True)
    original_size_bytes = db.Column(db.Integer, nullable=False)
    compressed_size_bytes = db.Column(db.Integer, nullable=False)
    is_primary = db.Column(
        db.Boolean, nullable=False, default=False, server_default=db.text("0")
    )
    sort_order = db.Column(
        db.Integer, nullable=False, default=0, server_default=db.text("0")
    )
    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        server_default=db.func.current_timestamp(),
    )

    dog = db.relationship("DogDetail", back_populates="photos")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "dog_id": self.dog_id,
            "original_filename": self.original_filename,
            "mime_type": self.mime_type,
            "width": self.width,
            "height": self.height,
            "original_size_bytes": self.original_size_bytes,
            "compressed_size_bytes": self.compressed_size_bytes,
            "is_primary": self.is_primary,
            "sort_order": self.sort_order,
            "compressed_url": f"/api/v1/dogs/photos/{self.id}/compressed",
            "original_url": f"/api/v1/dogs/photos/{self.id}/original",
            "created_at": format_utc(self.created_at),
        }

    def __repr__(self) -> str:
        return f"<DogPhoto id={self.id} dog_id={self.dog_id} primary={self.is_primary}>"
