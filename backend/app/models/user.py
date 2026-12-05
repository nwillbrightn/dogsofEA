from __future__ import annotations

import uuid

from app.extensions import db
from app.utils.security import format_utc, utc_now


class User(db.Model):
    __tablename__ = "users"
    __table_args__ = {
        "mysql_engine": "InnoDB",
        "mysql_charset": "utf8mb4",
        "mysql_collate": "utf8mb4_unicode_ci",
        "mysql_row_format": "DYNAMIC",
    }

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))

    # OAuth 2.0 / OIDC Identity (Google `sub` is immutable and authoritative)
    oauth_provider = db.Column(
        db.String(32), nullable=False, default="google", server_default="google"
    )
    google_sub = db.Column(db.String(255), unique=True, nullable=False, index=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    email_verified = db.Column(
        db.Boolean, nullable=False, default=False, server_default=db.text("0")
    )

    # Public Profile
    username = db.Column(db.String(50), unique=True, nullable=False, index=True)
    display_name = db.Column(db.String(120), nullable=False)
    given_name = db.Column(db.String(80), nullable=True)
    family_name = db.Column(db.String(80), nullable=True)
    avatar_url = db.Column(db.String(512), nullable=True)
    locale = db.Column(db.String(16), nullable=True)
    bio = db.Column(db.Text, nullable=True)
    location = db.Column(db.String(120), nullable=True)

    # Account Type: "individual" or "kennel"
    account_type = db.Column(
        db.String(20), nullable=False, default="individual", server_default="individual", index=True
    )
    kennel_name = db.Column(db.String(120), nullable=True, index=True)

    # Public Owner Contacts (optional, shared on dog showcase listings)
    contact_phone = db.Column(db.String(30), nullable=True)
    contact_email = db.Column(db.String(255), nullable=True)
    instagram_url = db.Column(db.String(255), nullable=True)

    # Legal Consent (Terms of Service & Privacy Policy)
    terms_accepted = db.Column(
        db.Boolean, nullable=False, default=False, server_default=db.text("0")
    )
    terms_accepted_at = db.Column(db.DateTime, nullable=True)
    terms_version = db.Column(db.String(20), nullable=True)
    privacy_accepted_at = db.Column(db.DateTime, nullable=True)

    # Security & Access Control
    role = db.Column(
        db.String(20), nullable=False, default="user", server_default="user", index=True
    )
    is_active = db.Column(
        db.Boolean, nullable=False, default=True, server_default=db.text("1"), index=True
    )
    token_version = db.Column(
        db.Integer, nullable=False, default=1, server_default=db.text("1")
    )

    # Audit & Lifecycle
    last_login_at = db.Column(db.DateTime, nullable=True)
    last_login_ip = db.Column(db.String(45), nullable=True)
    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        server_default=db.func.current_timestamp(),
    )
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        onupdate=utc_now,
        server_default=db.func.current_timestamp(),
    )
    deleted_at = db.Column(db.DateTime, nullable=True)

    refresh_tokens = db.relationship(
        "RefreshToken",
        back_populates="user",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )
    dogs = db.relationship(
        "DogDetail",
        back_populates="owner",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )

    def to_dict(self, *, include_private: bool = False) -> dict:
        data = {
            "id": self.id,
            "username": self.username,
            "display_name": self.display_name,
            "given_name": self.given_name,
            "family_name": self.family_name,
            "avatar_url": self.avatar_url,
            "bio": self.bio,
            "location": self.location,
            "account_type": self.account_type or "individual",
            "kennel_name": self.kennel_name if self.account_type == "kennel" else None,
            "contacts": {
                "phone": self.contact_phone,
                "email": self.contact_email,
                "instagram_url": self.instagram_url,
            },
            "role": self.role,
            "created_at": format_utc(self.created_at),
        }
        if include_private:
            data.update(
                {
                    "email": self.email,
                    "email_verified": self.email_verified,
                    "oauth_provider": self.oauth_provider,
                    "locale": self.locale,
                    "is_active": self.is_active,
                    "terms_accepted": bool(self.terms_accepted),
                    "terms_accepted_at": format_utc(self.terms_accepted_at),
                    "terms_version": self.terms_version,
                    "privacy_accepted_at": format_utc(self.privacy_accepted_at),
                    "last_login_at": format_utc(self.last_login_at),
                    "updated_at": format_utc(self.updated_at),
                }
            )
        return data

    def __repr__(self) -> str:
        return f"<User id={self.id} username={self.username}>"
