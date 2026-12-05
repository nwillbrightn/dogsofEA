from __future__ import annotations

from typing import Any

from flask import Flask

from app.config import get_config
from app.extensions import cors, db, jwt, limiter, migrate
from app.middleware import (
    register_error_handlers,
    register_jwt_callbacks,
    register_security_middleware,
)
from app.routes import register_routes


def create_app(
    config_name: str | None = None,
    *,
    config_overrides: dict[str, Any] | None = None,
) -> Flask:
    app = Flask(__name__)

    config_cls = get_config(config_name)
    app.config.from_object(config_cls)
    if config_overrides:
        app.config.update(config_overrides)
    config_cls.init_app(app)

    # Import models so SQLAlchemy / Flask-Migrate registers all tables.
    from app import models  # noqa: F401

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config.get("CORS_ORIGINS", [])}},
        supports_credentials=True,
        allow_headers=["Authorization", "Content-Type"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    )
    limiter.init_app(app)

    register_jwt_callbacks(jwt)
    register_security_middleware(app)
    register_error_handlers(app)
    register_routes(app)

    return app
