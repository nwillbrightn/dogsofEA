from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import urlencode

import requests
from flask import current_app
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from app.exceptions import ConfigurationError, OAuthError
from app.utils.security import constant_time_equals

VALID_GOOGLE_ISSUERS = frozenset({"accounts.google.com", "https://accounts.google.com"})


@dataclass(frozen=True)
class GoogleIdentity:
    sub: str
    email: str
    email_verified: bool
    name: str
    given_name: str | None
    family_name: str | None
    picture: str | None
    locale: str | None


class GoogleOAuthService:
    """Encapsulates Google OAuth 2.0 / OIDC authorization, token exchange, and ID token verification."""

    @staticmethod
    def _require_client_config(*, require_secret: bool = False) -> tuple[str, str, str]:
        client_id = current_app.config.get("GOOGLE_OAUTH_CLIENT_ID", "").strip()
        client_secret = current_app.config.get("GOOGLE_OAUTH_CLIENT_SECRET", "").strip()
        redirect_uri = current_app.config.get("GOOGLE_OAUTH_REDIRECT_URI", "").strip()

        if not client_id:
            raise ConfigurationError("GOOGLE_OAUTH_CLIENT_ID is not configured.")
        if require_secret and not client_secret:
            raise ConfigurationError("GOOGLE_OAUTH_CLIENT_SECRET is not configured.")
        if require_secret and not redirect_uri:
            raise ConfigurationError("GOOGLE_OAUTH_REDIRECT_URI is not configured.")
        return client_id, client_secret, redirect_uri

    @classmethod
    def build_authorization_url(
        cls,
        *,
        state: str,
        nonce: str,
        code_challenge: str,
    ) -> str:
        client_id, _, redirect_uri = cls._require_client_config(require_secret=True)
        scopes = current_app.config.get("GOOGLE_OAUTH_SCOPES", ("openid", "email", "profile"))
        params = {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": " ".join(scopes),
            "state": state,
            "nonce": nonce,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
            "prompt": "select_account",
        }
        auth_url = current_app.config["GOOGLE_AUTH_URL"]
        return f"{auth_url}?{urlencode(params)}"

    @classmethod
    def exchange_code_for_tokens(cls, *, code: str, code_verifier: str) -> dict:
        client_id, client_secret, redirect_uri = cls._require_client_config(require_secret=True)
        token_url = current_app.config["GOOGLE_TOKEN_URL"]

        payload = {
            "code": code,
            "client_id": client_id,
            "client_secret": client_secret,
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code",
            "code_verifier": code_verifier,
        }

        try:
            response = requests.post(
                token_url,
                data=payload,
                headers={"Accept": "application/json"},
                timeout=10,
            )
        except requests.RequestException as exc:
            raise OAuthError(
                "Failed to communicate with Google OAuth token endpoint.",
                status_code=502,
                error_code="oauth_provider_unreachable",
            ) from exc

        try:
            token_data = response.json()
        except ValueError as exc:
            raise OAuthError(
                "Received invalid response from Google OAuth token endpoint.",
                status_code=502,
                error_code="oauth_invalid_provider_response",
            ) from exc

        if response.status_code != 200 or "error" in token_data:
            provider_err = token_data.get("error_description") or token_data.get("error")
            raise OAuthError(
                f"Google token exchange failed: {provider_err or 'invalid authorization code'}.",
                status_code=401,
                error_code="oauth_token_exchange_failed",
            )

        if not token_data.get("id_token"):
            raise OAuthError(
                "Google OAuth response did not include an OpenID Connect id_token.",
                status_code=401,
                error_code="oauth_missing_id_token",
            )

        return token_data

    @classmethod
    def verify_id_token(
        cls,
        raw_id_token: str,
        *,
        expected_nonce: str | None = None,
    ) -> GoogleIdentity:
        client_id, _, _ = cls._require_client_config(require_secret=False)

        try:
            claims = google_id_token.verify_oauth2_token(
                raw_id_token,
                google_requests.Request(),
                audience=client_id,
                clock_skew_in_seconds=10,
            )
        except ValueError as exc:
            raise OAuthError(
                "Invalid or expired Google ID token.",
                status_code=401,
                error_code="invalid_google_id_token",
            ) from exc
        except Exception as exc:
            raise OAuthError(
                "Unable to verify Google ID token signature.",
                status_code=502,
                error_code="google_verification_failed",
            ) from exc

        issuer = claims.get("iss")
        if issuer not in VALID_GOOGLE_ISSUERS:
            raise OAuthError(
                "Google ID token has an untrusted issuer.",
                status_code=401,
                error_code="invalid_google_issuer",
            )

        if expected_nonce is not None:
            token_nonce = claims.get("nonce")
            if not constant_time_equals(token_nonce, expected_nonce):
                raise OAuthError(
                    "Google ID token nonce mismatch.",
                    status_code=401,
                    error_code="oauth_nonce_mismatch",
                )

        sub = str(claims.get("sub", "")).strip()
        email = str(claims.get("email", "")).strip().lower()
        email_verified = bool(claims.get("email_verified", False))

        if not sub or not email:
            raise OAuthError(
                "Google ID token is missing required identity claims.",
                status_code=401,
                error_code="incomplete_google_claims",
            )

        if not email_verified:
            raise OAuthError(
                "Google account email must be verified to sign in.",
                status_code=403,
                error_code="email_not_verified",
            )

        display_name = (
            str(claims.get("name", "")).strip()
            or str(claims.get("given_name", "")).strip()
            or email.split("@", 1)[0]
        )

        return GoogleIdentity(
            sub=sub,
            email=email,
            email_verified=email_verified,
            name=display_name[:120],
            given_name=(str(claims["given_name"]).strip()[:80] if claims.get("given_name") else None),
            family_name=(str(claims["family_name"]).strip()[:80] if claims.get("family_name") else None),
            picture=(str(claims["picture"]).strip()[:512] if claims.get("picture") else None),
            locale=(str(claims["locale"]).strip()[:16] if claims.get("locale") else None),
        )
