from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timezone


def utc_now() -> datetime:
    """Return timezone-naive UTC datetime safe for both MySQL DATETIME and SQLite."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def format_utc(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt.isoformat() + "Z"


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def constant_time_equals(a: str | None, b: str | None) -> bool:
    if not a or not b:
        return False
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))


def generate_random_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def generate_pkce_pair() -> tuple[str, str]:
    """Generate RFC 7636 PKCE (code_verifier, S256 code_challenge) pair."""
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return verifier, challenge


def slugify_username_base(source: str) -> str:
    """Build a safe lowercase alphanumeric/underscore username seed."""
    cleaned = re.sub(r"[^a-zA-Z0-9_]+", "_", source.strip().lower()).strip("_")
    cleaned = re.sub(r"_+", "_", cleaned)
    if len(cleaned) < 3:
        cleaned = f"doglover_{secrets.token_hex(3)}"
    return cleaned[:36]
