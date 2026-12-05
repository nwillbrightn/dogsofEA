from __future__ import annotations

from typing import Any

from app.exceptions import BadRequestError


def validate_cookie_consent_payload(payload: Any) -> dict[str, bool]:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")

    preferences = payload.get("preferences", False)
    analytics = payload.get("analytics", False)

    if not isinstance(preferences, bool) or not isinstance(analytics, bool):
        raise BadRequestError(
            "Fields 'preferences' and 'analytics' must be booleans."
        )

    return {
        "essential": True,
        "preferences": preferences,
        "analytics": analytics,
    }
