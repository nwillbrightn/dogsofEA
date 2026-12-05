from __future__ import annotations

from flask import Blueprint, current_app
from flask_jwt_extended import jwt_required

from app.controllers import AuthController
from app.extensions import limiter

auth_bp = Blueprint("auth", __name__, url_prefix="/api/v1/auth")


def _auth_rate_limit() -> str:
    return current_app.config.get("RATELIMIT_AUTH", "20 per minute")


@auth_bp.route("/google/login", methods=["GET"])
@limiter.limit(_auth_rate_limit)
def google_login():
    return AuthController.google_login()


@auth_bp.route("/google/callback", methods=["GET"])
@limiter.limit(_auth_rate_limit)
def google_callback():
    return AuthController.google_callback()


@auth_bp.route("/google/exchange", methods=["POST"])
@limiter.limit(_auth_rate_limit)
def google_exchange():
    return AuthController.google_exchange_ticket()


@auth_bp.route("/google/token", methods=["POST"])
@limiter.limit(_auth_rate_limit)
def google_id_token_login():
    return AuthController.google_id_token_login()


@auth_bp.route("/dev-login", methods=["POST"])
@limiter.limit(_auth_rate_limit)
def dev_demo_login():
    return AuthController.dev_demo_login()


@auth_bp.route("/refresh", methods=["POST"])
@limiter.limit(_auth_rate_limit)
def refresh():
    return AuthController.refresh()


@auth_bp.route("/logout", methods=["POST"])
@limiter.limit(_auth_rate_limit)
def logout():
    return AuthController.logout()


@auth_bp.route("/logout-all", methods=["POST"])
@jwt_required()
@limiter.limit(_auth_rate_limit)
def logout_all():
    return AuthController.logout_all()


@auth_bp.route("/me", methods=["GET"])
@jwt_required()
def me():
    return AuthController.me()
