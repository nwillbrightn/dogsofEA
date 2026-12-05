from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

from app.exceptions import BadRequestError

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_ALLOWED_PATTERN = re.compile(r"^\+?[0-9\s\-()]{7,25}$")
INSTAGRAM_HANDLE_PATTERN = re.compile(r"^[A-Za-z0-9._]{1,30}$")
ALLOWED_ACCOUNT_TYPES = frozenset({"individual", "kennel"})
CURRENT_TERMS_VERSION = "2026-12"


def _validate_optional_text(value: Any, *, field_name: str, max_len: int) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise BadRequestError(f"Field '{field_name}' must be a string or null.")
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > max_len:
        raise BadRequestError(f"Field '{field_name}' must be at most {max_len} characters.")
    return cleaned


def _validate_phone(value: Any) -> str | None:
    cleaned = _validate_optional_text(value, field_name="contact_phone", max_len=30)
    if cleaned is None:
        return None
    digits = re.sub(r"\D", "", cleaned)
    if not PHONE_ALLOWED_PATTERN.match(cleaned) or not (7 <= len(digits) <= 15):
        raise BadRequestError(
            "Phone number must contain 7 to 15 digits (e.g. +254 712 345 678)."
        )
    return cleaned


def _validate_contact_email(value: Any) -> str | None:
    cleaned = _validate_optional_text(value, field_name="contact_email", max_len=255)
    if cleaned is None:
        return None
    lowered = cleaned.lower()
    if not EMAIL_PATTERN.match(lowered):
        raise BadRequestError("Please enter a valid contact email address.")
    return lowered


def _validate_instagram_url(value: Any) -> str | None:
    cleaned = _validate_optional_text(value, field_name="instagram_url", max_len=255)
    if cleaned is None:
        return None

    if cleaned.startswith("@"):
        handle = cleaned[1:].strip()
        if not INSTAGRAM_HANDLE_PATTERN.match(handle):
            raise BadRequestError("Please enter a valid Instagram username or link.")
        return f"https://instagram.com/{handle}"

    if "://" not in cleaned and not cleaned.lower().startswith(("instagram.com/", "www.instagram.com/")):
        if INSTAGRAM_HANDLE_PATTERN.match(cleaned):
            return f"https://instagram.com/{cleaned}"
        raise BadRequestError("Please enter a valid Instagram username or link.")

    candidate = cleaned if "://" in cleaned else f"https://{cleaned}"
    parsed = urlparse(candidate)
    if parsed.scheme not in {"http", "https"}:
        raise BadRequestError("Instagram link must start with https://.")

    host = (parsed.netloc or "").lower()
    if host not in {"instagram.com", "www.instagram.com"}:
        raise BadRequestError("Link must be an instagram.com profile URL.")

    path_segments = [seg for seg in parsed.path.split("/") if seg]
    if not path_segments or not INSTAGRAM_HANDLE_PATTERN.match(path_segments[0]):
        raise BadRequestError("Instagram link must point to a valid profile username.")

    return f"https://instagram.com/{path_segments[0]}"


def validate_accept_terms_payload(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")

    accepted = payload.get("accepted")
    if accepted is not True:
        raise BadRequestError(
            "Please check the box to accept the Terms of Service and Privacy Policy."
        )

    result: dict[str, Any] = {
        "terms_accepted": True,
        "terms_version": CURRENT_TERMS_VERSION,
    }

    if "account_type" in payload:
        acct_type = str(payload.get("account_type", "")).strip().lower()
        if acct_type not in ALLOWED_ACCOUNT_TYPES:
            raise BadRequestError("Account type must be 'individual' or 'kennel'.")
        result["account_type"] = acct_type
        if acct_type == "kennel":
            kname = _validate_optional_text(
                payload.get("kennel_name"), field_name="kennel_name", max_len=120
            )
            if not kname:
                raise BadRequestError("Please enter your Kennel name.")
            result["kennel_name"] = kname
        else:
            result["kennel_name"] = None

    return result


def validate_update_profile_payload(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")

    updates: dict[str, Any] = {}

    if "display_name" in payload:
        name = _validate_optional_text(
            payload["display_name"], field_name="display_name", max_len=120
        )
        if not name:
            raise BadRequestError("Display name cannot be empty.")
        updates["display_name"] = name

    if "bio" in payload:
        updates["bio"] = _validate_optional_text(
            payload["bio"], field_name="bio", max_len=1000
        )

    if "location" in payload:
        updates["location"] = _validate_optional_text(
            payload["location"], field_name="location", max_len=120
        )

    if "account_type" in payload:
        raw_type = payload["account_type"]
        if not isinstance(raw_type, str) or raw_type.strip().lower() not in ALLOWED_ACCOUNT_TYPES:
            raise BadRequestError("Account type must be either 'individual' or 'kennel'.")
        acct_type = raw_type.strip().lower()
        updates["account_type"] = acct_type
        if acct_type == "individual":
            updates["kennel_name"] = None
        else:
            kname = _validate_optional_text(
                payload.get("kennel_name"), field_name="kennel_name", max_len=120
            )
            if not kname:
                raise BadRequestError(
                    "Please enter your kennel name when registering as a kennel."
                )
            updates["kennel_name"] = kname
    elif "kennel_name" in payload:
        updates["kennel_name"] = _validate_optional_text(
            payload["kennel_name"], field_name="kennel_name", max_len=120
        )

    if "terms_accepted" in payload:
        if not isinstance(payload["terms_accepted"], bool):
            raise BadRequestError("Field 'terms_accepted' must be a boolean.")
        if payload["terms_accepted"]:
            updates["terms_accepted"] = True
            updates["terms_version"] = CURRENT_TERMS_VERSION

    contacts = payload.get("contacts")
    if contacts is not None:
        if not isinstance(contacts, dict):
            raise BadRequestError("Field 'contacts' must be an object.")
        if "phone" in contacts:
            updates["contact_phone"] = _validate_phone(contacts["phone"])
        if "email" in contacts:
            updates["contact_email"] = _validate_contact_email(contacts["email"])
        if "instagram_url" in contacts:
            updates["instagram_url"] = _validate_instagram_url(contacts["instagram_url"])

    if "contact_phone" in payload:
        updates["contact_phone"] = _validate_phone(payload["contact_phone"])
    if "contact_email" in payload:
        updates["contact_email"] = _validate_contact_email(payload["contact_email"])
    if "instagram_url" in payload:
        updates["instagram_url"] = _validate_instagram_url(payload["instagram_url"])

    if not updates:
        raise BadRequestError("Provide at least one profile or contact field to update.")

    return updates
