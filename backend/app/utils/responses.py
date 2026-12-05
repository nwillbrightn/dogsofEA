from __future__ import annotations

from typing import Any

from flask import jsonify


def success_response(
    data: Any = None,
    *,
    message: str | None = None,
    status_code: int = 200,
    meta: dict[str, Any] | None = None,
):
    payload: dict[str, Any] = {"status": "success"}
    if message:
        payload["message"] = message
    if data is not None:
        payload["data"] = data
    if meta:
        payload["meta"] = meta
    return jsonify(payload), status_code


def error_response(
    *,
    code: str,
    message: str,
    status_code: int,
    details: dict[str, Any] | None = None,
):
    error_body: dict[str, Any] = {"code": code, "message": message}
    if details:
        error_body["details"] = details
    return jsonify({"status": "error", "error": error_body}), status_code
