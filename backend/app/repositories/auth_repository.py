from __future__ import annotations

from datetime import datetime

from app.extensions import db
from app.models.oauth_exchange_ticket import OAuthExchangeTicket
from app.models.oauth_state import OAuthState
from app.models.refresh_token import RefreshToken
from app.utils.security import utc_now


class AuthRepository:
    # --- OAuth State ---
    @staticmethod
    def create_oauth_state(
        *,
        provider: str,
        client_mode: str,
        state_hash: str,
        bind_hash: str,
        nonce: str,
        code_verifier: str,
        expires_at: datetime,
    ) -> OAuthState:
        record = OAuthState(
            provider=provider,
            client_mode=client_mode,
            state_hash=state_hash,
            bind_hash=bind_hash,
            nonce=nonce,
            code_verifier=code_verifier,
            expires_at=expires_at,
        )
        db.session.add(record)
        return record

    @staticmethod
    def get_oauth_state_by_hash(state_hash: str) -> OAuthState | None:
        return (
            db.session.query(OAuthState)
            .filter(OAuthState.state_hash == state_hash)
            .first()
        )

    @staticmethod
    def consume_oauth_state(record: OAuthState) -> None:
        record.consumed_at = utc_now()

    @staticmethod
    def purge_expired_oauth_states() -> int:
        now = utc_now()
        return (
            db.session.query(OAuthState)
            .filter(OAuthState.expires_at < now)
            .delete(synchronize_session=False)
        )

    # --- OAuth One-Time Exchange Tickets (Web Flow) ---
    @staticmethod
    def create_exchange_ticket(
        *,
        user_id: str,
        ticket_hash: str,
        is_new_user: bool,
        expires_at: datetime,
    ) -> OAuthExchangeTicket:
        record = OAuthExchangeTicket(
            user_id=user_id,
            ticket_hash=ticket_hash,
            is_new_user=is_new_user,
            expires_at=expires_at,
        )
        db.session.add(record)
        return record

    @staticmethod
    def get_exchange_ticket_by_hash(ticket_hash: str) -> OAuthExchangeTicket | None:
        return (
            db.session.query(OAuthExchangeTicket)
            .filter(OAuthExchangeTicket.ticket_hash == ticket_hash)
            .first()
        )

    @staticmethod
    def consume_exchange_ticket(record: OAuthExchangeTicket) -> None:
        record.consumed_at = utc_now()

    @staticmethod
    def purge_expired_exchange_tickets() -> int:
        now = utc_now()
        return (
            db.session.query(OAuthExchangeTicket)
            .filter(OAuthExchangeTicket.expires_at < now)
            .delete(synchronize_session=False)
        )

    # --- Refresh Tokens ---
    @staticmethod
    def create_refresh_token(
        *,
        user_id: str,
        jti: str,
        token_hash: str,
        family_id: str,
        expires_at: datetime,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> RefreshToken:
        record = RefreshToken(
            user_id=user_id,
            jti=jti,
            token_hash=token_hash,
            family_id=family_id,
            expires_at=expires_at,
            ip_address=ip_address,
            user_agent=user_agent[:255] if user_agent else None,
        )
        db.session.add(record)
        return record

    @staticmethod
    def get_refresh_token_by_jti(jti: str) -> RefreshToken | None:
        return (
            db.session.query(RefreshToken)
            .filter(RefreshToken.jti == jti)
            .first()
        )

    @staticmethod
    def get_refresh_token_by_hash(token_hash: str) -> RefreshToken | None:
        return (
            db.session.query(RefreshToken)
            .filter(RefreshToken.token_hash == token_hash)
            .first()
        )

    @staticmethod
    def revoke_refresh_token(
        record: RefreshToken, *, replaced_by_jti: str | None = None
    ) -> None:
        record.revoked_at = utc_now()
        if replaced_by_jti:
            record.replaced_by_jti = replaced_by_jti

    @staticmethod
    def revoke_token_family(family_id: str) -> int:
        now = utc_now()
        return (
            db.session.query(RefreshToken)
            .filter(
                RefreshToken.family_id == family_id,
                RefreshToken.revoked_at.is_(None),
            )
            .update({RefreshToken.revoked_at: now}, synchronize_session=False)
        )

    @staticmethod
    def revoke_all_user_tokens(user_id: str) -> int:
        now = utc_now()
        return (
            db.session.query(RefreshToken)
            .filter(
                RefreshToken.user_id == user_id,
                RefreshToken.revoked_at.is_(None),
            )
            .update({RefreshToken.revoked_at: now}, synchronize_session=False)
        )
