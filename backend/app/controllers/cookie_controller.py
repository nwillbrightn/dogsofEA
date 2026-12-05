from __future__ import annotations

import json
from urllib.parse import quote, unquote

from flask import current_app, make_response, request

from app.schemas import validate_cookie_consent_payload
from app.utils.responses import success_response
from app.utils.security import format_utc, utc_now


class CookieController:
    """Manages HTTP cookie consent preferences cleanly alongside browser banner state."""

    @staticmethod
    def _parse_consent_cookie() -> dict | None:
        raw = request.cookies.get(current_app.config["CONSENT_COOKIE_NAME"])
        if not raw:
            return None
        try:
            parsed = json.loads(unquote(raw))
        except (ValueError, TypeError):
            return None
        if not isinstance(parsed, dict):
            return None
        return {
            "essential": True,
            "preferences": bool(parsed.get("preferences", False)),
            "analytics": bool(parsed.get("analytics", False)),
            "updated_at": parsed.get("updated_at"),
        }

    @classmethod
    def get_consent(cls):
        parsed = cls._parse_consent_cookie()
        has_refresh_cookie = bool(
            request.cookies.get(current_app.config["REFRESH_COOKIE_NAME"])
        )
        if parsed is None:
            return success_response(
                data={
                    "decided": False,
                    "has_refresh_cookie": has_refresh_cookie,
                    "consent": {
                        "essential": True,
                        "preferences": False,
                        "analytics": False,
                        "updated_at": None,
                    },
                }
            )
        return success_response(
            data={
                "decided": True,
                "has_refresh_cookie": has_refresh_cookie,
                "consent": parsed,
            }
        )

    @staticmethod
    def set_consent():
        payload = request.get_json(silent=True)
        validated = validate_cookie_consent_payload(payload)
        consent_record = {
            **validated,
            "updated_at": format_utc(utc_now()),
        }

        response = make_response(
            success_response(
                data={"decided": True, "consent": consent_record},
                message="Cookie preferences saved.",
            )
        )
        response.set_cookie(
            key=current_app.config["CONSENT_COOKIE_NAME"],
            value=quote(json.dumps(consent_record, separators=(",", ":")), safe=""),
            max_age=int(current_app.config.get("CONSENT_COOKIE_MAX_AGE", 180 * 24 * 3600)),
            httponly=False,
            secure=bool(current_app.config.get("SESSION_COOKIE_SECURE", False)),
            samesite=current_app.config.get("SESSION_COOKIE_SAMESITE", "Lax"),
            path="/",
        )
        return response

    @staticmethod
    def reset_consent():
        response = make_response(
            success_response(
                data={"decided": False},
                message="Cookie consent reset.",
            )
        )
        response.delete_cookie(
            key=current_app.config["CONSENT_COOKIE_NAME"],
            path="/",
            secure=bool(current_app.config.get("SESSION_COOKIE_SECURE", False)),
            samesite=current_app.config.get("SESSION_COOKIE_SAMESITE", "Lax"),
        )
        return response
