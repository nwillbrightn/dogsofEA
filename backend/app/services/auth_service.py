from __future__ import annotations

import uuid
from datetime import timedelta

from flask import current_app
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    decode_token,
)

from app.exceptions import (
    BadRequestError,
    ConflictError,
    ForbiddenError,
    OAuthError,
    UnauthorizedError,
)
from app.extensions import db
from app.models.user import User
from app.repositories import AuthRepository, UserRepository
from app.services.google_oauth_service import GoogleIdentity, GoogleOAuthService
from app.utils.security import (
    constant_time_equals,
    generate_pkce_pair,
    generate_random_token,
    sha256_hex,
    utc_now,
)

VALID_CLIENT_MODES = frozenset({"api", "web"})


class AuthService:
    """Core authentication business logic for Google OAuth 2.0 and JWT session lifecycle."""

    @classmethod
    def initiate_google_login(cls, *, client_mode: str = "api") -> tuple[dict, str]:
        """Create PKCE/state/nonce records in MySQL and return Google's authorization URL."""
        normalized_mode = (client_mode or "api").strip().lower()
        if normalized_mode not in VALID_CLIENT_MODES:
            raise BadRequestError("Query parameter 'client' must be either 'api' or 'web'.")

        AuthRepository.purge_expired_oauth_states()

        state = generate_random_token(32)
        bind_token = generate_random_token(32)
        nonce = generate_random_token(32)
        code_verifier, code_challenge = generate_pkce_pair()

        ttl_seconds = int(current_app.config.get("OAUTH_STATE_TTL_SECONDS", 600))
        expires_at = utc_now() + timedelta(seconds=ttl_seconds)

        AuthRepository.create_oauth_state(
            provider="google",
            client_mode=normalized_mode,
            state_hash=sha256_hex(state),
            bind_hash=sha256_hex(bind_token),
            nonce=nonce,
            code_verifier=code_verifier,
            expires_at=expires_at,
        )
        db.session.commit()

        authorization_url = GoogleOAuthService.build_authorization_url(
            state=state,
            nonce=nonce,
            code_challenge=code_challenge,
        )

        return (
            {
                "authorization_url": authorization_url,
                "expires_in": ttl_seconds,
                "client": normalized_mode,
            },
            bind_token,
        )

    @staticmethod
    def resolve_state_client_mode(state: str | None) -> str:
        """Peek at client_mode for a state so web errors redirect cleanly to the frontend."""
        if not state:
            return "api"
        record = AuthRepository.get_oauth_state_by_hash(sha256_hex(state))
        if record is None:
            return "api"
        return record.client_mode or "api"

    @classmethod
    def handle_google_callback(
        cls,
        *,
        code: str | None,
        state: str | None,
        bind_token: str | None,
        provider_error: str | None = None,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> dict:
        if provider_error:
            raise OAuthError(
                f"Google authentication was denied or failed ({provider_error}).",
                status_code=401,
                error_code="oauth_provider_error",
            )

        if not code or not state:
            raise OAuthError(
                "Missing required OAuth callback parameters ('code' and 'state').",
                status_code=400,
                error_code="oauth_missing_params",
            )

        if not bind_token:
            raise OAuthError(
                "Missing OAuth state binding cookie. Please restart login.",
                status_code=401,
                error_code="oauth_state_binding_missing",
            )

        record = AuthRepository.get_oauth_state_by_hash(sha256_hex(state))
        if record is None or record.is_consumed or record.is_expired:
            raise OAuthError(
                "OAuth state is invalid, expired, or already used. Please restart login.",
                status_code=401,
                error_code="oauth_invalid_state",
            )

        if not constant_time_equals(record.bind_hash, sha256_hex(bind_token)):
            raise OAuthError(
                "OAuth state binding mismatch. Possible CSRF attempt blocked.",
                status_code=401,
                error_code="oauth_state_mismatch",
            )

        client_mode = record.client_mode or "api"

        # Consume single-use state immediately before external network calls.
        AuthRepository.consume_oauth_state(record)
        db.session.commit()

        token_payload = GoogleOAuthService.exchange_code_for_tokens(
            code=code,
            code_verifier=record.code_verifier,
        )
        identity = GoogleOAuthService.verify_id_token(
            token_payload["id_token"],
            expected_nonce=record.nonce,
        )

        if client_mode == "web":
            AuthRepository.purge_expired_exchange_tickets()
            user, is_new_user = cls._upsert_google_user(
                identity=identity,
                ip_address=ip_address,
            )
            raw_ticket = generate_random_token(32)
            ticket_ttl = int(current_app.config.get("OAUTH_TICKET_TTL_SECONDS", 60))
            AuthRepository.create_exchange_ticket(
                user_id=user.id,
                ticket_hash=sha256_hex(raw_ticket),
                is_new_user=is_new_user,
                expires_at=utc_now() + timedelta(seconds=ticket_ttl),
            )
            db.session.commit()
            return {
                "client_mode": "web",
                "ticket": raw_ticket,
                "expires_in": ticket_ttl,
            }

        auth_result = cls._complete_google_signin(
            identity=identity,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        return {
            "client_mode": "api",
            **auth_result,
        }

    @classmethod
    def exchange_oauth_ticket(
        cls,
        *,
        raw_ticket: str,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> dict:
        record = AuthRepository.get_exchange_ticket_by_hash(sha256_hex(raw_ticket))
        if record is None or record.is_consumed or record.is_expired:
            raise UnauthorizedError(
                "OAuth exchange ticket is invalid, expired, or already used.",
                error_code="invalid_exchange_ticket",
            )

        AuthRepository.consume_exchange_ticket(record)

        user = UserRepository.get_by_id(record.user_id)
        if user is None or not user.is_active or user.deleted_at is not None:
            db.session.commit()
            raise ForbiddenError(
                "This account is not active.",
                error_code="account_disabled",
            )

        tokens = cls._issue_token_pair(
            user=user,
            family_id=str(uuid.uuid4()),
            ip_address=ip_address,
            user_agent=user_agent,
        )
        db.session.commit()

        tokens_public = {k: v for k, v in tokens.items() if k != "refresh_jti"}
        return {
            "is_new_user": record.is_new_user,
            "user": user.to_dict(include_private=True),
            "tokens": tokens_public,
        }

    @classmethod
    def authenticate_with_google_id_token(
        cls,
        *,
        raw_id_token: str,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> dict:
        identity = GoogleOAuthService.verify_id_token(raw_id_token)
        return cls._complete_google_signin(
            identity=identity,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    @classmethod
    def authenticate_dev_demo_user(
        cls,
        *,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> dict:
        """Temporary local-development demo sign-in (strictly blocked in production)."""
        if (
            current_app.config.get("APP_ENV") == "production"
            or not current_app.config.get("ALLOW_DEV_LOGIN", False)
        ):
            raise ForbiddenError(
                "Demo sign-in is disabled in this environment.",
                error_code="dev_login_disabled",
            )

        demo_identity = GoogleIdentity(
            sub="dev-demo-user-001",
            email="amina.demo@dogsofea.local",
            email_verified=True,
            name="Amina Kamau",
            given_name="Amina",
            family_name="Kamau",
            picture=None,
            locale="en",
        )
        return cls._complete_google_signin(
            identity=demo_identity,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    @classmethod
    def _complete_google_signin(
        cls,
        *,
        identity: GoogleIdentity,
        ip_address: str | None,
        user_agent: str | None,
    ) -> dict:
        user, is_new_user = cls._upsert_google_user(identity=identity, ip_address=ip_address)
        tokens = cls._issue_token_pair(
            user=user,
            family_id=str(uuid.uuid4()),
            ip_address=ip_address,
            user_agent=user_agent,
        )
        db.session.commit()

        tokens_public = {k: v for k, v in tokens.items() if k != "refresh_jti"}
        return {
            "is_new_user": is_new_user,
            "user": user.to_dict(include_private=True),
            "tokens": tokens_public,
        }

    @classmethod
    def _upsert_google_user(
        cls,
        *,
        identity: GoogleIdentity,
        ip_address: str | None,
    ) -> tuple[User, bool]:
        now = utc_now()
        user = UserRepository.get_by_google_sub(identity.sub)

        if user is not None:
            if not user.is_active or user.deleted_at is not None:
                raise ForbiddenError(
                    "This account has been deactivated.",
                    error_code="account_disabled",
                )

            if user.email != identity.email:
                conflict = UserRepository.get_by_email(identity.email)
                if conflict is not None and conflict.id != user.id:
                    raise ConflictError(
                        "The Google email address is already linked to another account.",
                        error_code="email_conflict",
                    )
                user.email = identity.email

            user.email_verified = identity.email_verified
            if not user.display_name:
                user.display_name = identity.name
            if identity.given_name:
                user.given_name = identity.given_name
            if identity.family_name:
                user.family_name = identity.family_name
            if identity.picture and not user.avatar_url:
                user.avatar_url = identity.picture
            if identity.locale:
                user.locale = identity.locale
            user.last_login_at = now
            user.last_login_ip = ip_address
            return user, False

        existing_by_email = UserRepository.get_by_email(identity.email)
        if existing_by_email is not None:
            raise ConflictError(
                "An account with this email already exists under a different identity.",
                error_code="account_email_conflict",
            )

        username_seed = identity.name or identity.email.split("@", 1)[0]
        username = UserRepository.generate_unique_username(username_seed)

        user = User(
            oauth_provider="google",
            google_sub=identity.sub,
            email=identity.email,
            email_verified=identity.email_verified,
            username=username,
            display_name=identity.name,
            given_name=identity.given_name,
            family_name=identity.family_name,
            avatar_url=identity.picture,
            locale=identity.locale,
            role="user",
            is_active=True,
            token_version=1,
            last_login_at=now,
            last_login_ip=ip_address,
        )
        UserRepository.add(user)
        db.session.flush()
        return user, True

    @classmethod
    def _issue_token_pair(
        cls,
        *,
        user: User,
        family_id: str,
        ip_address: str | None,
        user_agent: str | None,
    ) -> dict:
        claims = {
            "tv": user.token_version,
            "role": user.role,
        }
        access_token = create_access_token(identity=user.id, additional_claims=claims)
        refresh_token = create_refresh_token(identity=user.id, additional_claims=claims)

        decoded_refresh = decode_token(refresh_token)
        refresh_jti = decoded_refresh["jti"]
        refresh_exp = utc_now() + current_app.config["JWT_REFRESH_TOKEN_EXPIRES"]

        AuthRepository.create_refresh_token(
            user_id=user.id,
            jti=refresh_jti,
            token_hash=sha256_hex(refresh_token),
            family_id=family_id,
            expires_at=refresh_exp,
            ip_address=ip_address,
            user_agent=user_agent,
        )

        access_expires_seconds = int(
            current_app.config["JWT_ACCESS_TOKEN_EXPIRES"].total_seconds()
        )
        refresh_expires_seconds = int(
            current_app.config["JWT_REFRESH_TOKEN_EXPIRES"].total_seconds()
        )

        return {
            "token_type": "Bearer",
            "access_token": access_token,
            "expires_in": access_expires_seconds,
            "refresh_token": refresh_token,
            "refresh_expires_in": refresh_expires_seconds,
            "refresh_jti": refresh_jti,
        }

    @classmethod
    def refresh_session(
        cls,
        *,
        raw_refresh_token: str,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> dict:
        try:
            decoded = decode_token(raw_refresh_token)
        except Exception as exc:
            raise UnauthorizedError(
                "Invalid or expired refresh token.",
                error_code="invalid_refresh_token",
            ) from exc

        if decoded.get("type") != "refresh":
            raise UnauthorizedError(
                "Provided token is not a refresh token.",
                error_code="invalid_token_type",
            )

        jti = decoded.get("jti")
        user_id = decoded.get("sub")
        token_version = decoded.get("tv")

        record = AuthRepository.get_refresh_token_by_jti(jti) if jti else None
        if record is None or not constant_time_equals(
            record.token_hash, sha256_hex(raw_refresh_token)
        ):
            raise UnauthorizedError(
                "Refresh token is not recognized.",
                error_code="invalid_refresh_token",
            )

        # Refresh token reuse detection: revoke the entire family immediately.
        if record.is_revoked:
            AuthRepository.revoke_token_family(record.family_id)
            db.session.commit()
            raise UnauthorizedError(
                "Refresh token reuse detected. Session family has been revoked.",
                error_code="refresh_token_reuse_detected",
            )

        if record.is_expired:
            AuthRepository.revoke_refresh_token(record)
            db.session.commit()
            raise UnauthorizedError(
                "Refresh token has expired.",
                error_code="refresh_token_expired",
            )

        user = UserRepository.get_by_id(user_id)
        if (
            user is None
            or not user.is_active
            or user.deleted_at is not None
            or token_version != user.token_version
        ):
            AuthRepository.revoke_token_family(record.family_id)
            db.session.commit()
            raise UnauthorizedError(
                "User session is no longer valid.",
                error_code="session_invalidated",
            )

        tokens = cls._issue_token_pair(
            user=user,
            family_id=record.family_id,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        AuthRepository.revoke_refresh_token(record, replaced_by_jti=tokens["refresh_jti"])
        db.session.commit()

        tokens_public = {k: v for k, v in tokens.items() if k != "refresh_jti"}
        return {
            "user": user.to_dict(include_private=True),
            "tokens": tokens_public,
        }

    @classmethod
    def logout(cls, *, raw_refresh_token: str) -> None:
        record = AuthRepository.get_refresh_token_by_hash(sha256_hex(raw_refresh_token))
        if record is not None and not record.is_revoked:
            AuthRepository.revoke_refresh_token(record)
            db.session.commit()

    @classmethod
    def logout_all_sessions(cls, *, user: User) -> None:
        user.token_version += 1
        AuthRepository.revoke_all_user_tokens(user.id)
        db.session.commit()
