from __future__ import annotations

from flask import make_response, request, send_file
from flask_jwt_extended import current_user, get_jwt_identity

from app.exceptions import UnauthorizedError
from app.schemas import (
    validate_create_dog_payload,
    validate_search_dogs_params,
    validate_update_dog_payload,
)
from app.services import DogService
from app.utils.responses import success_response


class DogController:
    @staticmethod
    def create_dog():
        payload = request.get_json(silent=True)
        validated = validate_create_dog_payload(payload)
        dog = DogService.register_dog(owner=current_user, data=validated)
        return success_response(
            data={"dog": dog},
            message="Dog registered successfully.",
            status_code=201,
        )

    @staticmethod
    def list_and_search_dogs():
        params = validate_search_dogs_params(request.args)
        owner_filter: str | None = None
        if params["mine_only"]:
            identity = get_jwt_identity()
            if not identity:
                raise UnauthorizedError(
                    "Authentication is required to filter by your own dogs."
                )
            owner_filter = identity

        result = DogService.search_dogs(params=params, owner_id=owner_filter)
        return success_response(data=result)

    @staticmethod
    def list_my_dogs():
        params = validate_search_dogs_params(request.args)
        result = DogService.search_dogs(params=params, owner_id=current_user.id)
        return success_response(data=result)

    @staticmethod
    def get_dog(dog_id: str):
        dog = DogService.get_dog(dog_id=dog_id)
        return success_response(data={"dog": dog})

    @staticmethod
    def update_dog(dog_id: str):
        payload = request.get_json(silent=True)
        updates = validate_update_dog_payload(payload)
        dog = DogService.update_dog(
            dog_id=dog_id,
            actor=current_user,
            updates=updates,
        )
        return success_response(
            data={"dog": dog},
            message="Dog details updated successfully.",
        )

    @staticmethod
    def delete_dog(dog_id: str):
        DogService.delete_dog(dog_id=dog_id, actor=current_user)
        return success_response(message="Dog record removed successfully.")

    @staticmethod
    def upload_photos(dog_id: str):
        files = request.files.getlist("photos")
        if not files:
            files = request.files.getlist("photo")

        primary_raw = request.form.get("primary_index")
        primary_index: int | None = None
        if primary_raw is not None and primary_raw.strip() != "":
            try:
                primary_index = int(primary_raw.strip())
            except ValueError:
                primary_index = None

        result = DogService.upload_dog_photos(
            dog_id=dog_id,
            actor=current_user,
            files=files,
            primary_index=primary_index,
        )
        return success_response(
            data=result,
            message="Dog photos uploaded successfully.",
            status_code=201,
        )

    @staticmethod
    def set_primary_photo(dog_id: str, photo_id: str):
        dog = DogService.set_primary_photo(
            dog_id=dog_id,
            photo_id=photo_id,
            actor=current_user,
        )
        return success_response(
            data={"dog": dog},
            message="Cover photo updated.",
        )

    @staticmethod
    def delete_photo(dog_id: str, photo_id: str):
        dog = DogService.delete_dog_photo(
            dog_id=dog_id,
            photo_id=photo_id,
            actor=current_user,
        )
        return success_response(
            data={"dog": dog},
            message="Photo deleted successfully.",
        )

    @staticmethod
    def serve_photo(photo_id: str, variant: str):
        file_path, mime_type = DogService.resolve_photo_file(
            photo_id=photo_id,
            variant=variant,
        )
        response = make_response(
            send_file(
                file_path,
                mimetype=mime_type,
                conditional=True,
                max_age=31_536_000,
            )
        )
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return response
