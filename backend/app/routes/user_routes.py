from __future__ import annotations

from flask import Blueprint
from flask_jwt_extended import jwt_required

from app.controllers import UserController

user_bp = Blueprint("users", __name__, url_prefix="/api/v1/users")


@user_bp.route("/me", methods=["GET"])
@jwt_required()
def get_my_profile():
    return UserController.get_my_profile()


@user_bp.route("/me", methods=["PATCH"])
@jwt_required()
def update_my_profile():
    return UserController.update_my_profile()


@user_bp.route("/me/accept-terms", methods=["POST"])
@jwt_required()
def accept_terms():
    return UserController.accept_terms()


@user_bp.route("/me", methods=["DELETE"])
@jwt_required()
def delete_my_account():
    return UserController.delete_my_account()


@user_bp.route("/<string:username>", methods=["GET"])
def get_public_profile(username: str):
    return UserController.get_public_profile(username)
