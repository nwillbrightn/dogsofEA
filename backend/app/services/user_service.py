from __future__ import annotations

import math
from typing import Any

from app.exceptions import BadRequestError, NotFoundError
from app.extensions import db
from app.models.dog_detail import DogDetail
from app.models.user import User
from app.repositories import AuthRepository, DogRepository, UserRepository
from app.services.media_service import MediaService
from app.utils.security import utc_now


class UserService:
    @staticmethod
    def update_profile(*, user: User, updates: dict[str, Any]) -> dict:
        target_account_type = updates.get("account_type", user.account_type or "individual")
        if target_account_type == "kennel":
            resulting_kennel = (
                updates["kennel_name"]
                if "kennel_name" in updates
                else user.kennel_name
            )
            if not resulting_kennel:
                raise BadRequestError(
                    "Please enter your kennel name while your account is set as a kennel."
                )

        if updates.get("terms_accepted") is True and not user.terms_accepted:
            now = utc_now()
            user.terms_accepted = True
            user.terms_accepted_at = now
            user.privacy_accepted_at = now

        for field, value in updates.items():
            setattr(user, field, value)

        db.session.commit()
        return user.to_dict(include_private=True)

    @staticmethod
    def accept_terms(*, user: User, data: dict[str, Any]) -> dict:
        now = utc_now()
        user.terms_accepted = True
        user.terms_accepted_at = now
        user.privacy_accepted_at = now
        user.terms_version = data["terms_version"]

        if "account_type" in data:
            user.account_type = data["account_type"]
            user.kennel_name = data.get("kennel_name")

        db.session.commit()
        return user.to_dict(include_private=True)

    @staticmethod
    def delete_my_account(*, user: User) -> None:
        """Delete user account, revoke all sessions, and remove all stored dog photos."""
        photo_paths: list[str] = []
        dogs = db.session.query(DogDetail).filter(DogDetail.owner_id == user.id).all()
        for dog in dogs:
            for photo in dog.photos or []:
                photo_paths.extend([photo.original_path, photo.compressed_path])

        AuthRepository.revoke_all_user_tokens(user.id)
        db.session.delete(user)
        db.session.commit()
        MediaService.delete_stored_files(*photo_paths)

    @staticmethod
    def get_public_profile_with_dogs(
        *,
        username: str,
        page: int = 1,
        per_page: int = 24,
    ) -> dict:
        cleaned = username.strip().lstrip("@").lower()
        user = UserRepository.get_by_username(cleaned)
        if user is None:
            raise NotFoundError("Member profile not found.", error_code="user_not_found")

        dogs, total = DogRepository.search(
            owner_id=user.id,
            sort="newest",
            page=page,
            per_page=per_page,
        )
        total_pages = max(1, math.ceil(total / per_page)) if total > 0 else 1

        return {
            "user": user.to_dict(include_private=False),
            "dogs": [dog.to_dict(include_owner=True) for dog in dogs],
            "pagination": {
                "page": page,
                "per_page": per_page,
                "total": total,
                "total_pages": total_pages,
                "has_next": page < total_pages and total > 0,
                "has_prev": page > 1,
            },
        }
