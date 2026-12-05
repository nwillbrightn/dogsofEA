from __future__ import annotations

from urllib.parse import parse_qs, urlparse

from app.extensions import db
from app.models import OAuthState, RefreshToken, User
from app.services.google_oauth_service import GoogleIdentity, GoogleOAuthService


def _fake_google_identity(
    *,
    sub: str = "google-sub-1001",
    email: str = "novert@example.com",
    email_verified: bool = True,
    name: str = "Novert DogLover",
) -> GoogleIdentity:
    return GoogleIdentity(
        sub=sub,
        email=email,
        email_verified=email_verified,
        name=name,
        given_name="Novert",
        family_name="DogLover",
        picture="https://lh3.googleusercontent.com/a/avatar.png",
        locale="en",
    )


def test_google_login_generates_pkce_state_nonce_and_cookie(client):
    res = client.get("/api/v1/auth/google/login")
    assert res.status_code == 200

    # Security headers & no-store on auth routes
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"
    assert "no-store" in res.headers["Cache-Control"]

    body = res.get_json()
    assert body["status"] == "success"
    auth_url = body["data"]["authorization_url"]

    parsed = urlparse(auth_url)
    params = parse_qs(parsed.query)
    assert parsed.netloc == "accounts.google.com"
    assert params["response_type"] == ["code"]
    assert params["code_challenge_method"] == ["S256"]
    assert len(params["code_challenge"][0]) >= 40
    assert len(params["state"][0]) >= 30
    assert len(params["nonce"][0]) >= 30
    assert "openid" in params["scope"][0]

    # HttpOnly state-binding cookie must be set
    set_cookie = res.headers.get("Set-Cookie", "")
    assert "dogsofea_oauth_bind=" in set_cookie
    assert "HttpOnly" in set_cookie


def test_google_callback_full_flow_creates_user_and_returns_tokens(client, monkeypatch):
    # Step 1: Initiate OAuth login
    init_res = client.get("/api/v1/auth/google/login")
    auth_url = init_res.get_json()["data"]["authorization_url"]
    params = parse_qs(urlparse(auth_url).query)
    state = params["state"][0]
    expected_nonce = params["nonce"][0]

    captured = {}

    def fake_exchange(cls, *, code: str, code_verifier: str):
        captured["code"] = code
        captured["code_verifier"] = code_verifier
        return {"id_token": "header.payload.signature"}

    def fake_verify(cls, raw_id_token: str, *, expected_nonce: str | None = None):
        captured["verified_nonce"] = expected_nonce
        return _fake_google_identity()

    monkeypatch.setattr(GoogleOAuthService, "exchange_code_for_tokens", classmethod(fake_exchange))
    monkeypatch.setattr(GoogleOAuthService, "verify_id_token", classmethod(fake_verify))

    # Step 2: Callback with matching state + cookie
    cb_res = client.get(f"/api/v1/auth/google/callback?code=auth-code-123&state={state}")
    assert cb_res.status_code == 200
    payload = cb_res.get_json()
    assert payload["status"] == "success"
    assert payload["data"]["is_new_user"] is True
    assert payload["data"]["user"]["email"] == "novert@example.com"
    assert payload["data"]["user"]["email_verified"] is True
    assert payload["data"]["tokens"]["token_type"] == "Bearer"
    assert payload["data"]["tokens"]["access_token"]
    assert payload["data"]["tokens"]["refresh_token"]

    assert captured["code"] == "auth-code-123"
    assert len(captured["code_verifier"]) >= 40
    assert captured["verified_nonce"] == expected_nonce

    # Single-use state replay must fail
    replay_res = client.get(f"/api/v1/auth/google/callback?code=auth-code-123&state={state}")
    assert replay_res.status_code == 401

    # Access token works on /me
    access_token = payload["data"]["tokens"]["access_token"]
    me_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert me_res.status_code == 200
    assert me_res.get_json()["data"]["user"]["email"] == "novert@example.com"


def test_google_callback_blocks_csrf_when_binding_cookie_missing(client):
    init_res = client.get("/api/v1/auth/google/login")
    state = parse_qs(urlparse(init_res.get_json()["data"]["authorization_url"]).query)["state"][0]

    # Clear cookies to simulate CSRF attack from another browser session
    client.delete_cookie("dogsofea_oauth_bind", path="/api/v1/auth/google")

    cb_res = client.get(f"/api/v1/auth/google/callback?code=fake-code&state={state}")
    assert cb_res.status_code == 401
    assert cb_res.get_json()["error"]["code"] == "oauth_state_binding_missing"


def test_google_id_token_login_and_refresh_rotation_with_reuse_detection(client, monkeypatch):
    monkeypatch.setattr(
        GoogleOAuthService,
        "verify_id_token",
        classmethod(lambda cls, raw_id_token, expected_nonce=None: _fake_google_identity()),
    )

    login_res = client.post(
        "/api/v1/auth/google/token",
        json={"id_token": "aaa.bbb.ccc"},
    )
    assert login_res.status_code == 200
    data = login_res.get_json()["data"]
    rt1 = data["tokens"]["refresh_token"]

    # Rotate refresh token rt1 -> rt2
    refresh_res = client.post("/api/v1/auth/refresh", json={"refresh_token": rt1})
    assert refresh_res.status_code == 200
    rt2 = refresh_res.get_json()["data"]["tokens"]["refresh_token"]
    assert rt2 != rt1

    # Replaying old rt1 must trigger reuse detection and revoke rt2's entire family
    replay_res = client.post("/api/v1/auth/refresh", json={"refresh_token": rt1})
    assert replay_res.status_code == 401
    assert replay_res.get_json()["error"]["code"] == "refresh_token_reuse_detected"

    # Now rt2 must ALSO be rejected because its family was revoked
    rt2_res = client.post("/api/v1/auth/refresh", json={"refresh_token": rt2})
    assert rt2_res.status_code == 401


def test_logout_all_immediately_revokes_existing_access_tokens(client, monkeypatch):
    monkeypatch.setattr(
        GoogleOAuthService,
        "verify_id_token",
        classmethod(lambda cls, raw_id_token, expected_nonce=None: _fake_google_identity()),
    )

    login_res = client.post(
        "/api/v1/auth/google/token",
        json={"id_token": "aaa.bbb.ccc"},
    )
    access_token = login_res.get_json()["data"]["tokens"]["access_token"]
    headers = {"Authorization": f"Bearer {access_token}"}

    # Logout all devices
    out_res = client.post("/api/v1/auth/logout-all", headers=headers)
    assert out_res.status_code == 200

    # Existing access token must be rejected immediately via token_version check
    me_res = client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 401
    assert me_res.get_json()["error"]["code"] == "token_revoked"

    # DB state sanity check
    user = db.session.query(User).filter_by(google_sub="google-sub-1001").one()
    assert user.token_version == 2
    active_tokens = (
        db.session.query(RefreshToken)
        .filter_by(user_id=user.id, revoked_at=None)
        .count()
    )
    assert active_tokens == 0


def test_web_oauth_flow_redirects_with_single_use_ticket_and_exchanges_for_tokens(
    client, monkeypatch
):
    init_res = client.get("/api/v1/auth/google/login?client=web")
    assert init_res.status_code == 200
    auth_url = init_res.get_json()["data"]["authorization_url"]
    state = parse_qs(urlparse(auth_url).query)["state"][0]

    monkeypatch.setattr(
        GoogleOAuthService,
        "exchange_code_for_tokens",
        classmethod(lambda cls, code, code_verifier: {"id_token": "a.b.c"}),
    )
    monkeypatch.setattr(
        GoogleOAuthService,
        "verify_id_token",
        classmethod(lambda cls, raw_id_token, expected_nonce=None: _fake_google_identity()),
    )

    cb_res = client.get(f"/api/v1/auth/google/callback?code=web-code&state={state}")
    assert cb_res.status_code == 302
    redirect_location = cb_res.headers["Location"]
    parsed_redirect = urlparse(redirect_location)
    assert parsed_redirect.path == "/auth/callback"

    ticket = parse_qs(parsed_redirect.query)["ticket"][0]
    assert len(ticket) >= 30
    # JWTs must NEVER appear in the redirect URL
    assert "access_token" not in redirect_location
    assert "refresh_token" not in redirect_location

    # Exchange single-use ticket for JWT tokens
    ex_res = client.post("/api/v1/auth/google/exchange", json={"ticket": ticket})
    assert ex_res.status_code == 200
    ex_data = ex_res.get_json()["data"]
    assert ex_data["user"]["email"] == "novert@example.com"
    assert ex_data["tokens"]["access_token"]
    assert ex_data["tokens"]["refresh_token"]

    # Replaying the same ticket must fail
    replay_res = client.post("/api/v1/auth/google/exchange", json={"ticket": ticket})
    assert replay_res.status_code == 401
    assert replay_res.get_json()["error"]["code"] == "invalid_exchange_ticket"

