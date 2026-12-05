from __future__ import annotations

from typing import Any

from app.exceptions import BadRequestError


def validate_google_id_token_payload(payload: Any) -> str:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")

    raw_token = payload.get("id_token")
    if not isinstance(raw_token, str) or not raw_token.strip():
        raise BadRequestError("Field 'id_token' is required and must be a non-empty string.")

    token = raw_token.strip()
    if token.count(".") != 2:
        raise BadRequestError("Field 'id_token' is not a valid JWT format.")

    return token


def validate_refresh_token_payload(payload: Any) -> str:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")

    raw_token = payload.get("refresh_token")
    if not isinstance(raw_token, str) or not raw_token.strip():
        raise BadRequestError(
            "Field 'refresh_token' is required and must be a non-empty string."
        )

    return raw_token.strip()


def validate_exchange_ticket_payload(payload: Any) -> str:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")

    raw_ticket = payload.get("ticket")
    if not isinstance(raw_ticket, str) or len(raw_ticket.strip()) < 20:
        raise BadRequestError(
            "Field 'ticket' is required and must be a valid OAuth exchange ticket."
        )

    return raw_ticket.strip()
