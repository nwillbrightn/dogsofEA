from __future__ import annotations

import uuid

from app.extensions import db
from app.utils.security import utc_now


class OAuthState(db.Model):
    """Short-lived, single-use OAuth 2.0 state, OIDC nonce, and PKCE verifier store."""

    __tablename__ = "oauth_states"
    __table_args__ = {
        "mysql_engine": "InnoDB",
        "mysql_charset": "utf8mb4",
        "mysql_collate": "utf8mb4_unicode_ci",
        "mysql_row_format": "DYNAMIC",
    }

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    provider = db.Column(
        db.String(32), nullable=False, default="google", server_default="google"
    )
    client_mode = db.Column(
        db.String(16), nullable=False, default="api", server_default="api"
    )
    state_hash = db.Column(db.String(64), unique=True, nullable=False, index=True)
    bind_hash = db.Column(db.String(64), nullable=False)
    nonce = db.Column(db.String(128), nullable=False)
    code_verifier = db.Column(db.String(128), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False, index=True)
    consumed_at = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(
        db.DateTime,
        nullable=False,
        default=utc_now,
        server_default=db.func.current_timestamp(),
    )

    @property
    def is_expired(self) -> bool:
        return utc_now() >= self.expires_at

    @property
    def is_consumed(self) -> bool:
        return self.consumed_at is not None

    def __repr__(self) -> str:
        return f"<OAuthState id={self.id} provider={self.provider}>"
