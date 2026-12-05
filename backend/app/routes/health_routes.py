from __future__ import annotations

from flask import Blueprint, current_app
from sqlalchemy import text

from app.extensions import db
from app.utils.responses import error_response, success_response

health_bp = Blueprint("health", __name__)


@health_bp.route("/", methods=["GET"])
def root():
    return success_response(
        message="DogsOfEA Backend is running!",
        data={"environment": current_app.config.get("APP_ENV")},
    )


@health_bp.route("/api/v1/health", methods=["GET"])
def health_check():
    try:
        db.session.execute(text("SELECT 1"))
    except Exception:
        return error_response(
            code="database_unavailable",
            message="Database health check failed.",
            status_code=503,
        )

    return success_response(
        message="Service is healthy.",
        data={
            "environment": current_app.config.get("APP_ENV"),
            "database": "connected",
        },
    )
