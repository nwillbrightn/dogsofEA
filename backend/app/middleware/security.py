from __future__ import annotations

import logging
from flask import Flask, request
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix

from app.exceptions import AppError
from app.repositories import AuthRepository, UserRepository
from app.utils.responses import error_response

logger = logging.getLogger(__name__)


def get_client_ip() -> str | None:
    """Return client IP (honors ProxyFix when TRUST_PROXY_COUNT > 0)."""
    return request.remote_addr


def register_security_middleware(app: Flask) -> None:
    proxy_count = int(app.config.get("TRUST_PROXY_COUNT", 0))
    if proxy_count > 0:
        app.wsgi_app = ProxyFix(  # type: ignore[assignment]
            app.wsgi_app,
            x_for=proxy_count,
            x_proto=proxy_count,
            x_host=proxy_count,
            x_prefix=proxy_count,
        )

    @app.before_request
    def enforce_https() -> tuple | None:
        if not app.config.get("FORCE_HTTPS", False):
            return None
        if request.is_secure:
            return None
        if request.path in {"/", "/health", "/api/v1/health"}:
            return None
        return error_response(
            code="https_required",
            message="HTTPS is required for this endpoint.",
            status_code=403,
        )

    @app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "geolocation=(), microphone=(), camera=()"
        )
        response.headers.setdefault(
            "Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"
        )
        response.headers.setdefault("X-Permitted-Cross-Domain-Policies", "none")

        if app.config.get("FORCE_HTTPS", False) or app.config.get("APP_ENV") == "production":
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )

        if request.path.startswith("/api/v1/auth"):
            response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, private"
            response.headers["Pragma"] = "no-cache"

        return response


def register_error_handlers(app: Flask) -> None:
    @app.errorhandler(AppError)
    def handle_app_error(exc: AppError):
        return error_response(
            code=exc.error_code,
            message=exc.message,
            status_code=exc.status_code,
            details=exc.details,
        )

    @app.errorhandler(429)
    def handle_rate_limit(exc):
        return error_response(
            code="rate_limit_exceeded",
            message="Too many requests. Please slow down and try again shortly.",
            status_code=429,
        )

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException):
        code = (exc.name or "http_error").lower().replace(" ", "_")
        return error_response(
            code=code,
            message=exc.description or exc.name or "Request failed.",
            status_code=exc.code or 500,
        )

    @app.errorhandler(Exception)
    def handle_unexpected_exception(exc: Exception):
        logger.exception("Unhandled exception on %s %s", request.method, request.path)
        message = str(exc) if app.config.get("DEBUG") else "An unexpected internal error occurred."
        return error_response(
            code="internal_server_error",
            message=message,
            status_code=500,
        )


def register_jwt_callbacks(jwt_manager) -> None:
    @jwt_manager.token_in_blocklist_loader
    def check_if_token_revoked(jwt_header, jwt_payload) -> bool:
        user_id = jwt_payload.get("sub")
        token_version = jwt_payload.get("tv")
        if not user_id:
            return True

        user = UserRepository.get_by_id(user_id)
        if user is None or not user.is_active or user.deleted_at is not None:
            return True

        if token_version != user.token_version:
            return True

        if jwt_payload.get("type") == "refresh":
            jti = jwt_payload.get("jti")
            if not jti:
                return True
            record = AuthRepository.get_refresh_token_by_jti(jti)
            if record is None or record.is_revoked or record.is_expired:
                return True

        return False

    @jwt_manager.user_lookup_loader
    def user_lookup_callback(_jwt_header, jwt_data):
        identity = jwt_data.get("sub")
        if not identity:
            return None
        return UserRepository.get_by_id(identity)

    @jwt_manager.expired_token_loader
    def expired_token_callback(jwt_header, jwt_payload):
        return error_response(
            code="token_expired",
            message="Authentication token has expired.",
            status_code=401,
        )

    @jwt_manager.invalid_token_loader
    def invalid_token_callback(reason: str):
        return error_response(
            code="invalid_token",
            message="Authentication token is invalid.",
            status_code=401,
        )

    @jwt_manager.unauthorized_loader
    def missing_token_callback(reason: str):
        return error_response(
            code="missing_token",
            message="Missing Authorization Bearer token.",
            status_code=401,
        )

    @jwt_manager.revoked_token_loader
    def revoked_token_callback(jwt_header, jwt_payload):
        return error_response(
            code="token_revoked",
            message="Authentication token has been revoked.",
            status_code=401,
        )
