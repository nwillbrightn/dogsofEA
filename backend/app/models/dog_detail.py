from __future__ import annotations

import uuid

from app.extensions import db
from app.utils.security import format_utc, utc_now


class DogDetail(db.Model):
    """Registered dog showcase entry stored in MySQL `dog_details`."""

    __tablename__ = "dog_details"
    __table_args__ = {
        "mysql_engine": "InnoDB",
        "mysql_charset": "utf8mb4",
        "mysql_collate": "utf8mb4_unicode_ci",
        "mysql_row_format": "DYNAMIC",
    }

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_id = db.Column(
        db.String(36),
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name = db.Column(db.String(120), nullable=True, index=True)
    # Month and Year only: YYYY-MM (e.g. "2024-03")
    dob = db.Column(db.String(7), nullable=False, index=True)
    description = db.Column(db.Text, nullable=True)
    # JSON Array of vaccine names/records
    vaccines = db.Column(db.JSON, nullable=False, default=list)
    # JSON Object of structured/extensible metadata (breed, location, sex, color, etc.)
    meta_data = db.Column(db.JSON, nullable=False, default=dict)

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        server_default=db.func.current_timestamp(),
        index=True,
    )
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
        server_default=db.func.current_timestamp(),
    )
    deleted_at = db.Column(db.DateTime, nullable=True, index=True)

    owner = db.relationship("User", back_populates="dogs")
    photos = db.relationship(
        "DogPhoto",
        back_populates="dog",
        cascade="all, delete-orphan",
        order_by="desc(DogPhoto.is_primary), asc(DogPhoto.sort_order), asc(DogPhoto.created_at)",
    )

    def to_dict(self, *, include_owner: bool = True) -> dict:
        data = {
            "id": self.id,
            "owner_id": self.owner_id,
            "name": self.name,
            "dob": self.dob,
            "description": self.description,
            "vaccines": self.vaccines if isinstance(self.vaccines, list) else [],
            "meta_data": self.meta_data if isinstance(self.meta_data, dict) else {},
            "photos": [photo.to_dict() for photo in (self.photos or [])],
            "created_at": format_utc(self.created_at),
            "updated_at": format_utc(self.updated_at),
        }
        if include_owner and self.owner is not None:
            account_type = self.owner.account_type or "individual"
            data["owner"] = {
                "id": self.owner.id,
                "username": self.owner.username,
                "display_name": self.owner.display_name,
                "avatar_url": self.owner.avatar_url,
                "location": self.owner.location,
                "account_type": account_type,
                "kennel_name": self.owner.kennel_name if account_type == "kennel" else None,
                "contacts": {
                    "phone": self.owner.contact_phone,
                    "email": self.owner.contact_email,
                    "instagram_url": self.owner.instagram_url,
                },
            }
        return data

    def __repr__(self) -> str:
        return f"<DogDetail id={self.id} name={self.name!r} dob={self.dob}>"
