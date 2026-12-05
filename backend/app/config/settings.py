from __future__ import annotations

import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import quote_plus

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]


def _load_environment() -> None:
    """Load environment variables from .env (and optional .env.<APP_ENV>)."""
    env_file = BASE_DIR / ".env"
    if env_file.exists():
        load_dotenv(env_file, override=False)

    app_env = os.getenv("APP_ENV", "").strip().lower()
    if app_env:
        env_specific = BASE_DIR / f".env.{app_env}"
        if env_specific.exists():
            load_dotenv(env_specific, override=False)


_load_environment()


def _as_bool(value: str | None, default: bool = False) -> bool:
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _as_int(value: str | None, default: int) -> int:
    if value is None or value.strip() == "":
        return default
    return int(value.strip())


def _as_list(value: str | None) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.split(",") if item.strip()]


def _build_mysql_uri() -> str:
    """Resolve SQLAlchemy URI from DATABASE_URL or individual MySQL DB_* vars."""
    direct_url = os.getenv("DATABASE_URL", "").strip()
    if direct_url:
        return direct_url

    host = os.getenv("DB_HOST", "").strip() or "127.0.0.1"
    port = os.getenv("DB_PORT", "").strip() or "3306"
    user = os.getenv("DB_USER", "").strip() or "root"
    password = os.getenv("DB_PASSWORD", "")
    name = os.getenv("DB_NAME", "").strip() or "dogsofea"
    charset = os.getenv("DB_CHARSET", "").strip() or "utf8mb4"

    encoded_user = quote_plus(user)
    if password:
        encoded_password = quote_plus(password)
        auth = f"{encoded_user}:{encoded_password}"
    else:
        auth = encoded_user

    return f"mysql+pymysql://{auth}@{host}:{port}/{name}?charset={charset}"


class BaseConfig:
    """Base configuration shared across all environments."""

    APP_ENV = os.getenv("APP_ENV", "development").strip().lower() or "development"
    DEBUG = _as_bool(os.getenv("FLASK_DEBUG"), default=False)
    TESTING = False

    APP_HOST = os.getenv("APP_HOST", "127.0.0.1")
    APP_PORT = _as_int(os.getenv("APP_PORT"), 5000)
    APP_BASE_URL = os.getenv("APP_BASE_URL", "http://127.0.0.1:5000").rstrip("/")
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")

    # Core security keys
    SECRET_KEY = os.getenv("SECRET_KEY", "").strip()
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "").strip()

    # Database (MySQL via PyMySQL / XAMPP locally)
    SQLALCHEMY_DATABASE_URI = _build_mysql_uri()
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_pre_ping": True,
        "pool_recycle": _as_int(os.getenv("DB_POOL_RECYCLE"), 1800),
    }

    # Google OAuth 2.0 / OIDC
    GOOGLE_OAUTH_CLIENT_ID = os.getenv("GOOGLE_OAUTH_CLIENT_ID", "").strip()
    GOOGLE_OAUTH_CLIENT_SECRET = os.getenv("GOOGLE_OAUTH_CLIENT_SECRET", "").strip()
    GOOGLE_OAUTH_REDIRECT_URI = (
        os.getenv("GOOGLE_OAUTH_REDIRECT_URI", "").strip()
        or f"{APP_BASE_URL}/api/v1/auth/google/callback"
    )
    GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
    GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
    GOOGLE_OAUTH_SCOPES = ("openid", "email", "profile")
    OAUTH_STATE_TTL_SECONDS = _as_int(os.getenv("OAUTH_STATE_TTL_SECONDS"), 600)
    OAUTH_TICKET_TTL_SECONDS = _as_int(os.getenv("OAUTH_TICKET_TTL_SECONDS"), 60)
    OAUTH_BIND_COOKIE_NAME = "dogsofea_oauth_bind"
    REFRESH_COOKIE_NAME = "dogsofea_refresh_token"
    CONSENT_COOKIE_NAME = "dogsofea_cookie_consent"
    CONSENT_COOKIE_MAX_AGE = 180 * 24 * 60 * 60  # 180 days

    # JWT configuration
    JWT_TOKEN_LOCATION = ["headers"]
    JWT_HEADER_NAME = "Authorization"
    JWT_HEADER_TYPE = "Bearer"
    JWT_ALGORITHM = "HS256"
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(
        minutes=_as_int(os.getenv("JWT_ACCESS_TOKEN_EXPIRES_MINUTES"), 15)
    )
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(
        days=_as_int(os.getenv("JWT_REFRESH_TOKEN_EXPIRES_DAYS"), 30)
    )
    JWT_DECODE_LEEWAY = 5

    # Development-only quick demo login (strictly disabled in production)
    ALLOW_DEV_LOGIN = False

    # HTTP / Cookie / CORS hardening
    MAX_CONTENT_LENGTH = 210 * 1024 * 1024  # Up to 10 x 20 MB photo uploads + form overhead
    UPLOAD_ROOT = os.getenv("UPLOAD_ROOT", "").strip() or str(
        BASE_DIR / "storage" / "uploads"
    )
    MAX_DOG_PHOTOS = 10
    MAX_PHOTO_SIZE_BYTES = 20 * 1024 * 1024  # 20 MB per photo
    COMPRESSED_IMAGE_MAX_EDGE = 1080
    COMPRESSED_IMAGE_QUALITY = 76
    COMPRESSED_IMAGE_MAX_BYTES = 950 * 1024  # Strictly under 1 MB (~950 KB ceiling)
    CORS_ORIGINS = _as_list(os.getenv("CORS_ORIGINS")) or [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SECURE = _as_bool(os.getenv("SESSION_COOKIE_SECURE"), default=False)
    SESSION_COOKIE_SAMESITE = os.getenv("SESSION_COOKIE_SAMESITE", "Lax").strip() or "Lax"
    FORCE_HTTPS = _as_bool(os.getenv("FORCE_HTTPS"), default=False)
    TRUST_PROXY_COUNT = _as_int(os.getenv("TRUST_PROXY_COUNT"), 0)

    # Rate limiting
    RATELIMIT_ENABLED = _as_bool(os.getenv("RATELIMIT_ENABLED"), default=True)
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://").strip() or "memory://"
    RATELIMIT_DEFAULT = os.getenv("RATELIMIT_DEFAULT", "200 per hour").strip() or "200 per hour"
    RATELIMIT_AUTH = os.getenv("RATELIMIT_AUTH", "20 per minute").strip() or "20 per minute"
    RATELIMIT_HEADERS_ENABLED = True

    @classmethod
    def init_app(cls, app) -> None:
        ssl_ca = os.getenv("DB_SSL_CA", "").strip()
        if ssl_ca:
            engine_opts = dict(app.config.get("SQLALCHEMY_ENGINE_OPTIONS", {}))
            connect_args = dict(engine_opts.get("connect_args", {}))
            connect_args["ssl"] = {"ca": ssl_ca}
            engine_opts["connect_args"] = connect_args
            app.config["SQLALCHEMY_ENGINE_OPTIONS"] = engine_opts


class DevelopmentConfig(BaseConfig):
    APP_ENV = "development"
    DEBUG = _as_bool(os.getenv("FLASK_DEBUG"), default=True)
    ALLOW_DEV_LOGIN = _as_bool(os.getenv("ALLOW_DEV_LOGIN"), default=True)
    SECRET_KEY = BaseConfig.SECRET_KEY or "dev-only-insecure-secret-key-change-me"
    JWT_SECRET_KEY = BaseConfig.JWT_SECRET_KEY or "dev-only-insecure-jwt-secret-change-me"


class TestingConfig(BaseConfig):
    APP_ENV = "testing"
    TESTING = True
    DEBUG = False
    ALLOW_DEV_LOGIN = True
    SECRET_KEY = "test-secret-key-at-least-thirty-two-bytes-long"
    JWT_SECRET_KEY = "test-jwt-secret-key-at-least-thirty-two-bytes"
    SQLALCHEMY_DATABASE_URI = os.getenv("TEST_DATABASE_URL", "sqlite:///:memory:")
    SQLALCHEMY_ENGINE_OPTIONS = {}
    GOOGLE_OAUTH_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com"
    GOOGLE_OAUTH_CLIENT_SECRET = "test-google-client-secret"
    GOOGLE_OAUTH_REDIRECT_URI = "http://127.0.0.1:5000/api/v1/auth/google/callback"
    RATELIMIT_ENABLED = False
    FORCE_HTTPS = False
    SESSION_COOKIE_SECURE = False


class ProductionConfig(BaseConfig):
    APP_ENV = "production"
    DEBUG = False
    ALLOW_DEV_LOGIN = False
    SESSION_COOKIE_SECURE = _as_bool(os.getenv("SESSION_COOKIE_SECURE"), default=True)
    FORCE_HTTPS = _as_bool(os.getenv("FORCE_HTTPS"), default=True)
    TRUST_PROXY_COUNT = _as_int(os.getenv("TRUST_PROXY_COUNT"), 1)
    SQLALCHEMY_ENGINE_OPTIONS = {
        **BaseConfig.SQLALCHEMY_ENGINE_OPTIONS,
        "pool_size": _as_int(os.getenv("DB_POOL_SIZE"), 10),
        "max_overflow": _as_int(os.getenv("DB_MAX_OVERFLOW"), 20),
    }

    @classmethod
    def init_app(cls, app) -> None:
        super().init_app(app)
        missing: list[str] = []
        for key in (
            "SECRET_KEY",
            "JWT_SECRET_KEY",
            "GOOGLE_OAUTH_CLIENT_ID",
            "GOOGLE_OAUTH_CLIENT_SECRET",
            "GOOGLE_OAUTH_REDIRECT_URI",
        ):
            if not app.config.get(key):
                missing.append(key)

        if missing:
            raise RuntimeError(
                f"Missing required production environment variables: {', '.join(missing)}"
            )

        if len(app.config["SECRET_KEY"]) < 32 or len(app.config["JWT_SECRET_KEY"]) < 32:
            raise RuntimeError(
                "SECRET_KEY and JWT_SECRET_KEY must each be at least 32 characters in production."
            )

        if app.config["SECRET_KEY"] == app.config["JWT_SECRET_KEY"]:
            raise RuntimeError("SECRET_KEY and JWT_SECRET_KEY must be distinct in production.")

        if "*" in app.config.get("CORS_ORIGINS", []):
            raise RuntimeError("Wildcard CORS origin '*' is not permitted in production.")


CONFIG_MAP = {
    "development": DevelopmentConfig,
    "dev": DevelopmentConfig,
    "local": DevelopmentConfig,
    "testing": TestingConfig,
    "test": TestingConfig,
    "production": ProductionConfig,
    "prod": ProductionConfig,
}


def get_config(config_name: str | None = None) -> type[BaseConfig]:
    name = (config_name or os.getenv("APP_ENV", "development")).strip().lower()
    if name not in CONFIG_MAP:
        raise ValueError(f"Unknown APP_ENV '{name}'. Expected one of: {', '.join(CONFIG_MAP)}")
    return CONFIG_MAP[name]
