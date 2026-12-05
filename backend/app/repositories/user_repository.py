from __future__ import annotations

import secrets

from app.extensions import db
from app.models.user import User
from app.utils.security import slugify_username_base


class UserRepository:
    @staticmethod
    def get_by_id(user_id: str) -> User | None:
        return db.session.get(User, user_id)

    @staticmethod
    def get_by_google_sub(google_sub: str) -> User | None:
        return db.session.query(User).filter(User.google_sub == google_sub).first()

    @staticmethod
    def get_by_email(email: str) -> User | None:
        return db.session.query(User).filter(User.email == email.lower()).first()

    @staticmethod
    def get_by_username(username: str) -> User | None:
        return (
            db.session.query(User)
            .filter(
                User.username == username.strip().lower(),
                User.is_active.is_(True),
                User.deleted_at.is_(None),
            )
            .first()
        )

    @staticmethod
    def username_exists(username: str) -> bool:
        return (
            db.session.query(User.id)
            .filter(User.username == username.lower())
            .first()
            is not None
        )

    @classmethod
    def generate_unique_username(cls, seed: str) -> str:
        base = slugify_username_base(seed)
        if not cls.username_exists(base):
            return base

        for _ in range(10):
            candidate = f"{base[:40]}_{secrets.token_hex(3)}"
            if not cls.username_exists(candidate):
                return candidate

        return f"user_{secrets.token_hex(6)}"

    @staticmethod
    def add(user: User) -> User:
        db.session.add(user)
        return user
