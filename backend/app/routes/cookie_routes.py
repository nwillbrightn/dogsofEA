from __future__ import annotations

from flask import Blueprint

from app.controllers import CookieController

cookie_bp = Blueprint("cookies", __name__, url_prefix="/api/v1/cookies")


@cookie_bp.route("/consent", methods=["GET"])
def get_consent():
    return CookieController.get_consent()


@cookie_bp.route("/consent", methods=["POST"])
def set_consent():
    return CookieController.set_consent()


@cookie_bp.route("/consent", methods=["DELETE"])
def reset_consent():
    return CookieController.reset_consent()
