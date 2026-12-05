from __future__ import annotations

from urllib.parse import urlencode

from flask import current_app, make_response, redirect, request
from flask_jwt_extended import current_user

from app.exceptions import AppError, BadRequestError
from app.middleware import get_client_ip
from app.schemas import (
    validate_exchange_ticket_payload,
    validate_google_id_token_payload,
    validate_refresh_token_payload,
)
from app.services import AuthService
from app.utils.responses import success_response


class AuthController:
    @staticmethod
    def _clear_bind_cookie(response) -> None:
        response.delete_cookie(
            key=current_app.config["OAUTH_BIND_COOKIE_NAME"],
            path="/api/v1/auth/google",
            httponly=True,
            secure=bool(current_app.config.get("SESSION_COOKIE_SECURE", False)),
            samesite=current_app.config.get("SESSION_COOKIE_SAMESITE", "Lax"),
        )

    @staticmethod
    def _set_refresh_cookie(response, *, refresh_token: str, max_age: int) -> None:
        response.set_cookie(
            key=current_app.config["REFRESH_COOKIE_NAME"],
            value=refresh_token,
            max_age=max_age,
            httponly=True,
            secure=bool(current_app.config.get("SESSION_COOKIE_SECURE", False)),
            samesite=current_app.config.get("SESSION_COOKIE_SAMESITE", "Lax"),
            path="/api/v1/auth",
        )

    @staticmethod
    def _clear_refresh_cookie(response) -> None:
        response.delete_cookie(
            key=current_app.config["REFRESH_COOKIE_NAME"],
            path="/api/v1/auth",
            httponly=True,
            secure=bool(current_app.config.get("SESSION_COOKIE_SECURE", False)),
            samesite=current_app.config.get("SESSION_COOKIE_SAMESITE", "Lax"),
        )

    @staticmethod
    def _extract_refresh_token() -> str:
        payload = request.get_json(silent=True)
        if isinstance(payload, dict) and payload.get("refresh_token"):
            return validate_refresh_token_payload(payload)

        cookie_token = request.cookies.get(current_app.config["REFRESH_COOKIE_NAME"])
        if cookie_token and cookie_token.strip():
            return cookie_token.strip()

        raise BadRequestError(
            "Refresh token must be provided in JSON body ('refresh_token') or HttpOnly session cookie."
        )

    @staticmethod
    def google_login():
        client_mode = request.args.get("client", "api").strip().lower()
        data, bind_token = AuthService.initiate_google_login(client_mode=client_mode)

        should_redirect = request.args.get("redirect", "false").strip().lower() in {
            "1",
            "true",
            "yes",
        }
        if should_redirect:
            response = make_response(redirect(data["authorization_url"], code=302))
        else:
            response = make_response(
                success_response(
                    data=data,
                    message="Google OAuth 2.0 authorization URL generated.",
                )
            )

        response.set_cookie(
            key=current_app.config["OAUTH_BIND_COOKIE_NAME"],
            value=bind_token,
            max_age=data["expires_in"],
            httponly=True,
            secure=bool(current_app.config.get("SESSION_COOKIE_SECURE", False)),
            samesite=current_app.config.get("SESSION_COOKIE_SAMESITE", "Lax"),
            path="/api/v1/auth/google",
        )
        return response

    @classmethod
    def google_callback(cls):
        cookie_name = current_app.config["OAUTH_BIND_COOKIE_NAME"]
        bind_token = request.cookies.get(cookie_name)
        state = request.args.get("state")
        inferred_client_mode = AuthService.resolve_state_client_mode(state)

        try:
            result = AuthService.handle_google_callback(
                code=request.args.get("code"),
                state=state,
                bind_token=bind_token,
                provider_error=request.args.get("error"),
                ip_address=get_client_ip(),
                user_agent=request.headers.get("User-Agent"),
            )
        except AppError as exc:
            if inferred_client_mode == "web":
                frontend_url = current_app.config["FRONTEND_URL"].rstrip("/")
                query = urlencode({"error": exc.error_code, "message": exc.message})
                response = make_response(
                    redirect(f"{frontend_url}/auth/callback?{query}", code=302)
                )
                cls._clear_bind_cookie(response)
                return response
            raise

        if result.get("client_mode") == "web":
            frontend_url = current_app.config["FRONTEND_URL"].rstrip("/")
            query = urlencode({"ticket": result["ticket"]})
            response = make_response(
                redirect(f"{frontend_url}/auth/callback?{query}", code=302)
            )
            cls._clear_bind_cookie(response)
            return response

        api_data = {k: v for k, v in result.items() if k != "client_mode"}
        response = make_response(
            success_response(
                data=api_data,
                message="Authenticated with Google successfully.",
            )
        )
        cls._clear_bind_cookie(response)
        cls._set_refresh_cookie(
            response,
            refresh_token=api_data["tokens"]["refresh_token"],
            max_age=api_data["tokens"]["refresh_expires_in"],
        )
        return response

    @classmethod
    def google_exchange_ticket(cls):
        payload = request.get_json(silent=True)
        raw_ticket = validate_exchange_ticket_payload(payload)

        result = AuthService.exchange_oauth_ticket(
            raw_ticket=raw_ticket,
            ip_address=get_client_ip(),
            user_agent=request.headers.get("User-Agent"),
        )
        response = make_response(
            success_response(
                data=result,
                message="OAuth ticket exchanged for session tokens successfully.",
            )
        )
        cls._set_refresh_cookie(
            response,
            refresh_token=result["tokens"]["refresh_token"],
            max_age=result["tokens"]["refresh_expires_in"],
        )
        return response

    @classmethod
    def google_id_token_login(cls):
        payload = request.get_json(silent=True)
        raw_id_token = validate_google_id_token_payload(payload)

        result = AuthService.authenticate_with_google_id_token(
            raw_id_token=raw_id_token,
            ip_address=get_client_ip(),
            user_agent=request.headers.get("User-Agent"),
        )
        response = make_response(
            success_response(
                data=result,
                message="Authenticated with Google ID token successfully.",
            )
        )
        cls._set_refresh_cookie(
            response,
            refresh_token=result["tokens"]["refresh_token"],
            max_age=result["tokens"]["refresh_expires_in"],
        )
        return response

    @classmethod
    def dev_demo_login(cls):
        result = AuthService.authenticate_dev_demo_user(
            ip_address=get_client_ip(),
            user_agent=request.headers.get("User-Agent"),
        )
        response = make_response(
            success_response(
                data=result,
                message="Signed in with demo test user.",
            )
        )
        cls._set_refresh_cookie(
            response,
            refresh_token=result["tokens"]["refresh_token"],
            max_age=result["tokens"]["refresh_expires_in"],
        )
        return response

    @classmethod
    def refresh(cls):
        raw_refresh_token = cls._extract_refresh_token()

        result = AuthService.refresh_session(
            raw_refresh_token=raw_refresh_token,
            ip_address=get_client_ip(),
            user_agent=request.headers.get("User-Agent"),
        )
        response = make_response(
            success_response(
                data=result,
                message="Session tokens rotated successfully.",
            )
        )
        cls._set_refresh_cookie(
            response,
            refresh_token=result["tokens"]["refresh_token"],
            max_age=result["tokens"]["refresh_expires_in"],
        )
        return response

    @classmethod
    def logout(cls):
        raw_refresh_token = cls._extract_refresh_token()
        AuthService.logout(raw_refresh_token=raw_refresh_token)
        response = make_response(success_response(message="Logged out successfully."))
        cls._clear_refresh_cookie(response)
        return response

    @classmethod
    def logout_all(cls):
        AuthService.logout_all_sessions(user=current_user)
        response = make_response(
            success_response(message="All active sessions have been revoked.")
        )
        cls._clear_refresh_cookie(response)
        return response

    @staticmethod
    def me():
        return success_response(
            data={"user": current_user.to_dict(include_private=True)},
        )
