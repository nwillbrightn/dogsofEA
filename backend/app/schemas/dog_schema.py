from __future__ import annotations

import json
import re
from typing import Any

from app.exceptions import BadRequestError
from app.utils.security import utc_now

DOB_PATTERN = re.compile(r"^(199\d|20\d\d)-(0[1-9]|1[0-2])$")
ALLOWED_SORTS = frozenset({"newest", "oldest", "dob_desc", "dob_asc", "name_asc"})
EAST_AFRICAN_CURRENCIES = frozenset({"KES", "UGX", "TZS", "RWF", "BIF"})
MAX_VACCINES = 50
MAX_METADATA_KEYS = 30
MAX_METADATA_BYTES = 16_384
MAX_SALE_PRICE = 100_000_000_000


def _validate_dob(value: Any, *, field_name: str = "dob") -> str:
    if not isinstance(value, str):
        raise BadRequestError(
            f"Field '{field_name}' must be a month/year string in 'YYYY-MM' format."
        )
    cleaned = value.strip()
    match = DOB_PATTERN.match(cleaned)
    if not match:
        raise BadRequestError(
            f"Field '{field_name}' must be a valid month and year in 'YYYY-MM' format (e.g. '2024-03')."
        )

    year = int(match.group(1))
    month = int(match.group(2))
    now = utc_now()
    if (year, month) > (now.year, now.month):
        raise BadRequestError(f"Field '{field_name}' cannot be in the future.")

    return cleaned


def _validate_name(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise BadRequestError("Field 'name' must be a string or null.")
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > 120:
        raise BadRequestError("Field 'name' must be at most 120 characters.")
    return cleaned


def _validate_description(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise BadRequestError("Field 'description' must be a string or null.")
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > 5000:
        raise BadRequestError("Field 'description' must be at most 5000 characters.")
    return cleaned


def _validate_vaccines(value: Any) -> list[str]:
    if value is None:
        return []
    if not isinstance(value, list):
        raise BadRequestError("Field 'vaccines' must be a JSON array of vaccine names.")
    if len(value) > MAX_VACCINES:
        raise BadRequestError(f"Field 'vaccines' can contain at most {MAX_VACCINES} entries.")

    cleaned_list: list[str] = []
    seen_lower: set[str] = set()
    for idx, item in enumerate(value):
        if not isinstance(item, str) or not item.strip():
            raise BadRequestError(
                f"Field 'vaccines[{idx}]' must be a non-empty string."
            )
        entry = item.strip()
        if len(entry) > 80:
            raise BadRequestError(
                f"Field 'vaccines[{idx}]' must be at most 80 characters."
            )
        lowered = entry.lower()
        if lowered not in seen_lower:
            seen_lower.add(lowered)
            cleaned_list.append(entry)

    return cleaned_list


def _validate_meta_value(key: str, value: Any, depth: int = 0) -> Any:
    if depth > 2:
        raise BadRequestError(f"Field 'meta_data.{key}' exceeds maximum nesting depth.")
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        if len(value) > 500:
            raise BadRequestError(f"Field 'meta_data.{key}' string value exceeds 500 characters.")
        return value.strip()
    if isinstance(value, list):
        if len(value) > 30:
            raise BadRequestError(f"Field 'meta_data.{key}' list exceeds 30 items.")
        return [_validate_meta_value(key, v, depth + 1) for v in value]
    if isinstance(value, dict):
        if len(value) > 20:
            raise BadRequestError(f"Field 'meta_data.{key}' object exceeds 20 keys.")
        return {
            str(k).strip()[:64]: _validate_meta_value(f"{key}.{k}", v, depth + 1)
            for k, v in value.items()
            if str(k).strip()
        }
    raise BadRequestError(f"Field 'meta_data.{key}' contains an unsupported JSON type.")


def _validate_meta_data(value: Any) -> dict[str, Any]:
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise BadRequestError("Field 'meta_data' must be a JSON object.")
    if len(value) > MAX_METADATA_KEYS:
        raise BadRequestError(
            f"Field 'meta_data' can have at most {MAX_METADATA_KEYS} top-level keys."
        )

    cleaned: dict[str, Any] = {}
    for raw_key, raw_val in value.items():
        if not isinstance(raw_key, str) or not raw_key.strip():
            raise BadRequestError("All keys in 'meta_data' must be non-empty strings.")
        key = raw_key.strip()
        if len(key) > 64:
            raise BadRequestError(f"Metadata key '{key[:20]}...' exceeds 64 characters.")
        cleaned[key] = _validate_meta_value(key, raw_val, depth=0)

    # Enforce For Sale clause rules (East African currency + positive price)
    if "for_sale" in cleaned:
        if not isinstance(cleaned["for_sale"], bool):
            raise BadRequestError("Field 'for_sale' must be true or false.")

        if cleaned["for_sale"]:
            raw_currency = cleaned.get("currency")
            if not isinstance(raw_currency, str) or raw_currency.strip().upper() not in EAST_AFRICAN_CURRENCIES:
                raise BadRequestError(
                    "Please select an East African currency (KES, UGX, TZS, RWF, or BIF) when listing a dog for sale."
                )
            cleaned["currency"] = raw_currency.strip().upper()

            raw_price = cleaned.get("price")
            if isinstance(raw_price, bool) or not isinstance(raw_price, (int, float)):
                raise BadRequestError("Please enter a valid numeric price when listing a dog for sale.")
            if raw_price <= 0 or raw_price > MAX_SALE_PRICE:
                raise BadRequestError("Price must be greater than 0.")
            cleaned["price"] = round(float(raw_price), 2) if isinstance(raw_price, float) and not raw_price.is_integer() else int(raw_price)
        else:
            cleaned.pop("for_sale", None)
            cleaned.pop("currency", None)
            cleaned.pop("price", None)
    else:
        cleaned.pop("currency", None)
        cleaned.pop("price", None)

    serialized_size = len(json.dumps(cleaned, ensure_ascii=False).encode("utf-8"))
    if serialized_size > MAX_METADATA_BYTES:
        raise BadRequestError("Field 'meta_data' payload exceeds the 16 KB limit.")

    return cleaned


def validate_create_dog_payload(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")

    if "dob" not in payload or payload.get("dob") in (None, ""):
        raise BadRequestError(
            "Field 'dob' (month and year in 'YYYY-MM' format) is required."
        )

    return {
        "name": _validate_name(payload.get("name")),
        "dob": _validate_dob(payload.get("dob")),
        "description": _validate_description(payload.get("description")),
        "vaccines": _validate_vaccines(payload.get("vaccines", [])),
        "meta_data": _validate_meta_data(payload.get("meta_data", {})),
    }


def validate_update_dog_payload(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")

    updates: dict[str, Any] = {}
    if "name" in payload:
        updates["name"] = _validate_name(payload["name"])
    if "dob" in payload:
        updates["dob"] = _validate_dob(payload["dob"])
    if "description" in payload:
        updates["description"] = _validate_description(payload["description"])
    if "vaccines" in payload:
        updates["vaccines"] = _validate_vaccines(payload["vaccines"])
    if "meta_data" in payload:
        updates["meta_data"] = _validate_meta_data(payload["meta_data"])

    if not updates:
        raise BadRequestError("Provide at least one updatable field.")

    return updates


def validate_search_dogs_params(args) -> dict[str, Any]:
    q = (args.get("q") or "").strip()[:120] or None
    vaccine = (args.get("vaccine") or "").strip()[:80] or None
    breed = (args.get("breed") or "").strip()[:80] or None
    location = (args.get("location") or "").strip()[:80] or None

    dob = (args.get("dob") or "").strip() or None
    if dob:
        dob = _validate_dob(dob, field_name="dob")

    dob_from = (args.get("dob_from") or "").strip() or None
    if dob_from:
        dob_from = _validate_dob(dob_from, field_name="dob_from")

    dob_to = (args.get("dob_to") or "").strip() or None
    if dob_to:
        dob_to = _validate_dob(dob_to, field_name="dob_to")

    if dob_from and dob_to and dob_from > dob_to:
        raise BadRequestError("Query parameter 'dob_from' cannot be after 'dob_to'.")

    unnamed_raw = (args.get("unnamed") or "").strip().lower()
    unnamed_only = unnamed_raw in {"1", "true", "yes"}

    for_sale_raw = (args.get("for_sale") or "").strip().lower()
    for_sale_only = for_sale_raw in {"1", "true", "yes"}

    currency = (args.get("currency") or "").strip().upper() or None
    if currency and currency not in EAST_AFRICAN_CURRENCIES:
        raise BadRequestError(
            "Invalid currency filter. Choose from KES, UGX, TZS, RWF, or BIF."
        )

    account_type = (args.get("account_type") or "").strip().lower() or None
    if account_type and account_type not in {"individual", "kennel"}:
        raise BadRequestError("Invalid account_type filter. Choose 'individual' or 'kennel'.")

    mine_raw = (args.get("mine") or "").strip().lower()
    mine_only = mine_raw in {"1", "true", "yes"}

    sort = (args.get("sort") or "newest").strip().lower()
    if sort not in ALLOWED_SORTS:
        raise BadRequestError(
            f"Invalid 'sort' value. Choose from: {', '.join(sorted(ALLOWED_SORTS))}."
        )

    try:
        page = max(1, int(args.get("page", 1)))
    except (TypeError, ValueError) as exc:
        raise BadRequestError("Query parameter 'page' must be a positive integer.") from exc

    try:
        per_page = int(args.get("per_page", 12))
    except (TypeError, ValueError) as exc:
        raise BadRequestError(
            "Query parameter 'per_page' must be a positive integer."
        ) from exc
    per_page = max(1, min(50, per_page))

    return {
        "q": q,
        "vaccine": vaccine,
        "breed": breed,
        "location": location,
        "dob": dob,
        "dob_from": dob_from,
        "dob_to": dob_to,
        "unnamed_only": unnamed_only,
        "for_sale_only": for_sale_only,
        "currency": currency,
        "account_type": account_type,
        "mine_only": mine_only,
        "sort": sort,
        "page": page,
        "per_page": per_page,
    }
