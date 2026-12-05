from __future__ import annotations

import uuid

from app.extensions import db
from app.utils.security import utc_now


class OAuthExchangeTicket(db.Model):
    """Short-lived (60s), single-use opaque ticket for browser OAuth callback -> token exchange.

    Prevents JWT access/refresh tokens from ever appearing in browser URLs, history, or logs.
    """

    __tablename__ = "oauth_exchange_tickets"
    __table_args__ = {
        "mysql_engine": "InnoDB",
        "mysql_charset": "utf8mb4",
        "mysql_collate": "utf8mb4_unicode_ci",
        "mysql_row_format": "DYNAMIC",
    }

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = db.Column(
        db.String(36),
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    ticket_hash = db.Column(db.String(64), unique=True, nullable=False, index=True)
    is_new_user = db.Column(
        db.Boolean, nullable=False, default=False, server_default=db.text("0")
    )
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
        return f"<OAuthExchangeTicket id={self.id} user_id={self.user_id}>"
