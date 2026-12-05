from __future__ import annotations

from flask import Blueprint
from flask_jwt_extended import jwt_required

from app.controllers import DogController

dog_bp = Blueprint("dogs", __name__, url_prefix="/api/v1/dogs")


@dog_bp.route("", methods=["GET"])
@jwt_required(optional=True)
def search_dogs():
    return DogController.list_and_search_dogs()


@dog_bp.route("", methods=["POST"])
@jwt_required()
def register_dog():
    return DogController.create_dog()


@dog_bp.route("/mine", methods=["GET"])
@jwt_required()
def list_my_dogs():
    return DogController.list_my_dogs()


@dog_bp.route("/photos/<string:photo_id>/<string:variant>", methods=["GET"])
def serve_dog_photo(photo_id: str, variant: str):
    return DogController.serve_photo(photo_id, variant)


@dog_bp.route("/<string:dog_id>", methods=["GET"])
def get_dog(dog_id: str):
    return DogController.get_dog(dog_id)


@dog_bp.route("/<string:dog_id>", methods=["PATCH"])
@jwt_required()
def update_dog(dog_id: str):
    return DogController.update_dog(dog_id)


@dog_bp.route("/<string:dog_id>", methods=["DELETE"])
@jwt_required()
def delete_dog(dog_id: str):
    return DogController.delete_dog(dog_id)


@dog_bp.route("/<string:dog_id>/photos", methods=["POST"])
@jwt_required()
def upload_dog_photos(dog_id: str):
    return DogController.upload_photos(dog_id)


@dog_bp.route("/<string:dog_id>/photos/<string:photo_id>/primary", methods=["PATCH"])
@jwt_required()
def set_primary_dog_photo(dog_id: str, photo_id: str):
    return DogController.set_primary_photo(dog_id, photo_id)


@dog_bp.route("/<string:dog_id>/photos/<string:photo_id>", methods=["DELETE"])
@jwt_required()
def delete_dog_photo(dog_id: str, photo_id: str):
    return DogController.delete_photo(dog_id, photo_id)
