from __future__ import annotations

import pytest

from app import create_app


def test_production_config_rejects_blank_secrets():
    with pytest.raises(RuntimeError, match="Missing required production environment variables"):
        create_app(
            "production",
            config_overrides={
                "SECRET_KEY": "",
                "JWT_SECRET_KEY": "",
                "GOOGLE_OAUTH_CLIENT_ID": "",
                "GOOGLE_OAUTH_CLIENT_SECRET": "",
                "GOOGLE_OAUTH_REDIRECT_URI": "",
            },
        )


def test_production_config_rejects_identical_secrets():
    same_key = "a" * 40
    with pytest.raises(RuntimeError, match="must be distinct"):
        create_app(
            "production",
            config_overrides={
                "SECRET_KEY": same_key,
                "JWT_SECRET_KEY": same_key,
                "GOOGLE_OAUTH_CLIENT_ID": "prod-client-id",
                "GOOGLE_OAUTH_CLIENT_SECRET": "prod-client-secret",
                "GOOGLE_OAUTH_REDIRECT_URI": "https://api.dogsofea.com/api/v1/auth/google/callback",
            },
        )
