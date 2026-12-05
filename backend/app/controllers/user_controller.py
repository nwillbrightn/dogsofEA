from __future__ import annotations

from flask import current_app, make_response, request
from flask_jwt_extended import current_user

from app.schemas import validate_accept_terms_payload, validate_update_profile_payload
from app.services import UserService
from app.utils.responses import success_response


class UserController:
    @staticmethod
    def get_my_profile():
        return success_response(
            data={"user": current_user.to_dict(include_private=True)}
        )

    @staticmethod
    def update_my_profile():
        payload = request.get_json(silent=True)
        updates = validate_update_profile_payload(payload)
        updated_user = UserService.update_profile(user=current_user, updates=updates)
        return success_response(
            data={"user": updated_user},
            message="Profile and contact details updated successfully.",
        )

    @staticmethod
    def accept_terms():
        payload = request.get_json(silent=True)
        validated = validate_accept_terms_payload(payload)
        updated_user = UserService.accept_terms(user=current_user, data=validated)
        return success_response(
            data={"user": updated_user},
            message="Terms of Service and Privacy Policy accepted.",
        )

    @staticmethod
    def delete_my_account():
        UserService.delete_my_account(user=current_user)
        response = make_response(
            success_response(message="Your account and photos have been deleted.")
        )
        response.delete_cookie(
            key=current_app.config["REFRESH_COOKIE_NAME"],
            path="/api/v1/auth",
            httponly=True,
            secure=bool(current_app.config.get("SESSION_COOKIE_SECURE", False)),
            samesite=current_app.config.get("SESSION_COOKIE_SAMESITE", "Lax"),
        )
        return response

    @staticmethod
    def get_public_profile(username: str):
        try:
            page = max(1, int(request.args.get("page", 1)))
        except (TypeError, ValueError):
            page = 1
        try:
            per_page = max(1, min(50, int(request.args.get("per_page", 24))))
        except (TypeError, ValueError):
            per_page = 24

        result = UserService.get_public_profile_with_dogs(
            username=username,
            page=page,
            per_page=per_page,
        )
        return success_response(data=result)
