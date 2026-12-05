from __future__ import annotations

from flask import Flask

from .auth_routes import auth_bp
from .cookie_routes import cookie_bp
from .dog_routes import dog_bp
from .health_routes import health_bp
from .user_routes import user_bp


def register_routes(app: Flask) -> None:
    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(cookie_bp)
    app.register_blueprint(dog_bp)
    app.register_blueprint(user_bp)


__all__ = ["auth_bp", "cookie_bp", "dog_bp", "health_bp", "register_routes", "user_bp"]
