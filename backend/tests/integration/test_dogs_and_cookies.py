from __future__ import annotations

from app.services.google_oauth_service import GoogleIdentity, GoogleOAuthService


def _login_user(client, monkeypatch, *, sub: str = "sub-dog-owner-1", email: str = "owner1@example.com", name: str = "Owner One"):
    monkeypatch.setattr(
        GoogleOAuthService,
        "verify_id_token",
        classmethod(
            lambda cls, raw_id_token, expected_nonce=None: GoogleIdentity(
                sub=sub,
                email=email,
                email_verified=True,
                name=name,
                given_name="Owner",
                family_name="One",
                picture=None,
                locale="en",
            )
        ),
    )
    res = client.post("/api/v1/auth/google/token", json={"id_token": "hdr.pay.sig"})
    assert res.status_code == 200
    return res, res.get_json()["data"]


def test_cookie_consent_endpoints_and_httponly_refresh_cookie(client, monkeypatch):
    # Default consent before user decides
    get_initial = client.get("/api/v1/cookies/consent")
    assert get_initial.status_code == 200
    assert get_initial.get_json()["data"]["decided"] is False
    assert get_initial.get_json()["data"]["consent"]["essential"] is True

    # Save custom consent
    save_res = client.post(
        "/api/v1/cookies/consent",
        json={"preferences": True, "analytics": False},
    )
    assert save_res.status_code == 200
    assert "dogsofea_cookie_consent=" in save_res.headers.get("Set-Cookie", "")

    # Consent persists across requests via HTTP cookie
    after_res = client.get("/api/v1/cookies/consent")
    after_data = after_res.get_json()["data"]
    assert after_data["decided"] is True
    assert after_data["consent"]["preferences"] is True
    assert after_data["consent"]["analytics"] is False

    # Login sets HttpOnly refresh cookie
    login_res, _ = _login_user(client, monkeypatch)
    set_cookie_hdr = login_res.headers.get("Set-Cookie", "")
    assert "dogsofea_refresh_token=" in set_cookie_hdr
    assert "HttpOnly" in set_cookie_hdr

    # Refresh succeeds using ONLY the HttpOnly cookie (empty JSON body)
    cookie_refresh = client.post("/api/v1/auth/refresh", json={})
    assert cookie_refresh.status_code == 200
    assert cookie_refresh.get_json()["data"]["tokens"]["access_token"]

    # Logout succeeds using HttpOnly cookie and clears it
    cookie_logout = client.post("/api/v1/auth/logout", json={})
    assert cookie_logout.status_code == 200

    # Reset consent
    reset_res = client.delete("/api/v1/cookies/consent")
    assert reset_res.status_code == 200
    assert client.get("/api/v1/cookies/consent").get_json()["data"]["decided"] is False


def test_dog_registration_requires_auth_and_supports_nullable_name_dob_vaccines_metadata(
    client, monkeypatch
):
    # Unauthenticated registration must be rejected
    unauth = client.post(
        "/api/v1/dogs",
        json={"name": "Simba", "dob": "2024-03"},
    )
    assert unauth.status_code == 401

    _, auth_data = _login_user(client, monkeypatch)
    headers = {"Authorization": f"Bearer {auth_data['tokens']['access_token']}"}

    # Invalid DOB format rejected (must be YYYY-MM only)
    bad_dob = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={"name": "Simba", "dob": "2024-03-15"},
    )
    assert bad_dob.status_code == 400

    # Register dog with full fields
    create1 = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={
            "name": "Simba",
            "dob": "2024-03",
            "description": "Energetic Karura trail runner with a textbook dorsal ridge.",
            "vaccines": ["Rabies", "DHPP", "rabies", "Parvovirus"],
            "meta_data": {
                "breed": "Rhodesian Ridgeback",
                "location": "Nairobi",
                "sex": "Male",
                "weight_kg": 34.5,
                "temperament": "Loyal & alert",
            },
        },
    )
    assert create1.status_code == 201
    dog1 = create1.get_json()["data"]["dog"]
    assert dog1["name"] == "Simba"
    assert dog1["dob"] == "2024-03"
    # Deduplicated case-insensitively
    assert dog1["vaccines"] == ["Rabies", "DHPP", "Parvovirus"]
    assert dog1["meta_data"]["breed"] == "Rhodesian Ridgeback"
    assert dog1["created_at"]
    assert dog1["updated_at"]

    # Register an UNNAMED dog (name = null)
    create2 = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={
            "name": None,
            "dob": "2025-11",
            "description": "Rescued puppy found near Entebbe, gentle and playful.",
            "vaccines": ["Parvovirus"],
            "meta_data": {
                "breed": "Basenji",
                "location": "Kampala",
                "rescue": True,
            },
        },
    )
    assert create2.status_code == 201
    dog2 = create2.get_json()["data"]["dog"]
    assert dog2["name"] is None
    assert dog2["dob"] == "2025-11"


def test_dog_search_filters_ownership_and_soft_delete(client, monkeypatch):
    _, owner1 = _login_user(client, monkeypatch, sub="sub-1", email="a@example.com", name="Amina")
    h1 = {"Authorization": f"Bearer {owner1['tokens']['access_token']}"}

    d1 = client.post(
        "/api/v1/dogs",
        headers=h1,
        json={
            "name": "Simba",
            "dob": "2023-06",
            "description": "Loves morning runs in Nairobi.",
            "vaccines": ["Rabies", "DHPP"],
            "meta_data": {"breed": "Rhodesian Ridgeback", "location": "Nairobi"},
        },
    ).get_json()["data"]["dog"]

    d2 = client.post(
        "/api/v1/dogs",
        headers=h1,
        json={
            "name": None,
            "dob": "2025-02",
            "description": "Quiet Basenji pup from Kampala.",
            "vaccines": ["Parvovirus"],
            "meta_data": {"breed": "Basenji", "location": "Kampala"},
        },
    ).get_json()["data"]["dog"]

    # Public search by keyword across meta_data/description
    res_q = client.get("/api/v1/dogs?q=ridgeback")
    assert res_q.status_code == 200
    assert len(res_q.get_json()["data"]["dogs"]) == 1
    assert res_q.get_json()["data"]["dogs"][0]["id"] == d1["id"]

    # Search by vaccine
    res_vax = client.get("/api/v1/dogs?vaccine=parvovirus")
    assert res_vax.status_code == 200
    assert len(res_vax.get_json()["data"]["dogs"]) == 1
    assert res_vax.get_json()["data"]["dogs"][0]["id"] == d2["id"]

    # Search by unnamed=true
    res_unnamed = client.get("/api/v1/dogs?unnamed=true")
    assert len(res_unnamed.get_json()["data"]["dogs"]) == 1
    assert res_unnamed.get_json()["data"]["dogs"][0]["name"] is None

    # Search by breed + location + DOB range
    res_combo = client.get("/api/v1/dogs?breed=basenji&location=kampala&dob_from=2025-01&dob_to=2025-12")
    assert len(res_combo.get_json()["data"]["dogs"]) == 1

    # Different user cannot edit or delete Owner 1's dog
    _, owner2 = _login_user(client, monkeypatch, sub="sub-2", email="b@example.com", name="Brian")
    h2 = {"Authorization": f"Bearer {owner2['tokens']['access_token']}"}
    forbid_patch = client.patch(f"/api/v1/dogs/{d1['id']}", headers=h2, json={"name": "Stolen"})
    assert forbid_patch.status_code == 403
    forbid_del = client.delete(f"/api/v1/dogs/{d1['id']}", headers=h2)
    assert forbid_del.status_code == 403

    # Owner 1 updates and soft-deletes their own dog
    ok_patch = client.patch(
        f"/api/v1/dogs/{d2['id']}",
        headers=h1,
        json={"name": "Zuri"},
    )
    assert ok_patch.status_code == 200
    assert ok_patch.get_json()["data"]["dog"]["name"] == "Zuri"

    ok_del = client.delete(f"/api/v1/dogs/{d1['id']}", headers=h1)
    assert ok_del.status_code == 200

    # Soft-deleted dog no longer appears in search
    after_del = client.get("/api/v1/dogs").get_json()["data"]["dogs"]
    assert len(after_del) == 1
    assert after_del[0]["id"] == d2["id"]


def test_dev_demo_login_works_in_dev_and_blocked_when_disabled(client, app):
    res = client.post("/api/v1/auth/dev-login")
    assert res.status_code == 200
    data = res.get_json()["data"]
    assert data["user"]["email"] == "amina.demo@dogsofea.local"
    assert data["tokens"]["access_token"]

    # Demo user can register a dog immediately
    headers = {"Authorization": f"Bearer {data['tokens']['access_token']}"}
    dog_res = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={"name": "Kibo", "dob": "2024-06", "vaccines": ["Rabies"], "meta_data": {"breed": "Africanis"}},
    )
    assert dog_res.status_code == 201

    # Strictly disabled when ALLOW_DEV_LOGIN is False (e.g. production)
    app.config["ALLOW_DEV_LOGIN"] = False
    blocked = client.post("/api/v1/auth/dev-login")
    assert blocked.status_code == 403
    assert blocked.get_json()["error"]["code"] == "dev_login_disabled"


def test_user_contacts_update_and_for_sale_east_african_currency_validation(
    client, monkeypatch
):
    _, auth_data = _login_user(
        client, monkeypatch, sub="sub-seller", email="seller@example.com", name="Neema"
    )
    headers = {"Authorization": f"Bearer {auth_data['tokens']['access_token']}"}

    # Update profile contacts (including @handle Instagram shorthand)
    bad_ig = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"contacts": {"instagram_url": "https://evil.example.com/phish"}},
    )
    assert bad_ig.status_code == 400

    bad_phone = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"contacts": {"phone": "123"}},
    )
    assert bad_phone.status_code == 400

    ok_profile = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={
            "location": "Nairobi",
            "bio": "Breeder & trainer in Westlands.",
            "contacts": {
                "phone": "+254 712 345 678",
                "email": "neema.kennel@example.com",
                "instagram_url": "@neema_dogs_ea",
            },
        },
    )
    assert ok_profile.status_code == 200
    updated_user = ok_profile.get_json()["data"]["user"]
    assert updated_user["contacts"]["phone"] == "+254 712 345 678"
    assert updated_user["contacts"]["email"] == "neema.kennel@example.com"
    assert updated_user["contacts"]["instagram_url"] == "https://instagram.com/neema_dogs_ea"

    # Non-East African currency must be rejected when for_sale=True
    bad_currency = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={
            "name": "Simba",
            "dob": "2024-04",
            "meta_data": {"for_sale": True, "currency": "USD", "price": 500},
        },
    )
    assert bad_currency.status_code == 400

    # Missing price rejected when for_sale=True
    missing_price = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={
            "name": "Simba",
            "dob": "2024-04",
            "meta_data": {"for_sale": True, "currency": "KES"},
        },
    )
    assert missing_price.status_code == 400

    # Valid For Sale dog with East African currency (KES)
    sale_res = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={
            "name": "Simba",
            "dob": "2024-04",
            "description": "Healthy vaccinated Ridgeback puppy.",
            "vaccines": ["Rabies", "DHPP"],
            "meta_data": {
                "breed": "Rhodesian Ridgeback",
                "location": "Nairobi",
                "for_sale": True,
                "currency": "kes",
                "price": 45000,
            },
        },
    )
    assert sale_res.status_code == 201
    sale_dog = sale_res.get_json()["data"]["dog"]
    assert sale_dog["meta_data"]["for_sale"] is True
    assert sale_dog["meta_data"]["currency"] == "KES"
    assert sale_dog["meta_data"]["price"] == 45000
    # Owner contacts included on dog listing
    assert sale_dog["owner"]["contacts"]["phone"] == "+254 712 345 678"
    assert sale_dog["owner"]["contacts"]["instagram_url"] == "https://instagram.com/neema_dogs_ea"

    # Register a non-sale dog and verify ?for_sale=true & ?currency=KES filters
    client.post(
        "/api/v1/dogs",
        headers=headers,
        json={
            "name": "Zuri",
            "dob": "2024-08",
            "meta_data": {"breed": "Basenji", "for_sale": False},
        },
    )

    for_sale_list = client.get("/api/v1/dogs?for_sale=true&currency=KES").get_json()["data"]["dogs"]
    assert len(for_sale_list) == 1
    assert for_sale_list[0]["id"] == sale_dog["id"]

    # Editing off For Sale strips stale price and currency
    off_sale = client.patch(
        f"/api/v1/dogs/{sale_dog['id']}",
        headers=headers,
        json={"meta_data": {"breed": "Rhodesian Ridgeback", "for_sale": False}},
    )
    assert off_sale.status_code == 200
    off_meta = off_sale.get_json()["data"]["dog"]["meta_data"]
    assert "for_sale" not in off_meta
    assert "price" not in off_meta
    assert "currency" not in off_meta


def test_public_owner_profile_returns_owner_details_and_all_their_dogs(
    client, monkeypatch
):
    _, amina = _login_user(
        client,
        monkeypatch,
        sub="sub-amina-pub",
        email="amina.pub@example.com",
        name="Amina Kamau",
    )
    h1 = {"Authorization": f"Bearer {amina['tokens']['access_token']}"}
    username = amina["user"]["username"]

    client.patch(
        "/api/v1/users/me",
        headers=h1,
        json={
            "location": "Nairobi",
            "bio": "Lover of East African hounds.",
            "contacts": {
                "phone": "+254 700 123 456",
                "instagram_url": "@amina_dogs",
            },
        },
    )

    client.post(
        "/api/v1/dogs",
        headers=h1,
        json={"name": "Simba", "dob": "2024-03", "vaccines": ["Rabies"]},
    )
    client.post(
        "/api/v1/dogs",
        headers=h1,
        json={"name": "Zuri", "dob": "2025-01", "vaccines": ["DHPP"]},
    )

    # Another user registers a dog (must NOT show up on Amina's profile)
    _, other = _login_user(
        client,
        monkeypatch,
        sub="sub-other-pub",
        email="other@example.com",
        name="Brian",
    )
    client.post(
        "/api/v1/dogs",
        headers={"Authorization": f"Bearer {other['tokens']['access_token']}"},
        json={"name": "Rex", "dob": "2023-08"},
    )

    # Unauthenticated visitor can view Amina's public profile & all her dogs
    pub_res = client.get(f"/api/v1/users/{username}")
    assert pub_res.status_code == 200
    pub_data = pub_res.get_json()["data"]
    assert pub_data["user"]["username"] == username
    assert pub_data["user"]["display_name"] == "Amina Kamau"
    assert pub_data["user"]["contacts"]["phone"] == "+254 700 123 456"
    # Private Google sign-in email must NOT be leaked publicly
    assert "email" not in pub_data["user"]
    assert pub_data["pagination"]["total"] == 2
    assert {d["name"] for d in pub_data["dogs"]} == {"Simba", "Zuri"}

    # Missing username returns 404
    not_found = client.get("/api/v1/users/nobody_here_xyz")
    assert not_found.status_code == 404


def test_terms_acceptance_kennel_profile_search_and_account_deletion(
    client, monkeypatch
):
    _, user_data = _login_user(
        client,
        monkeypatch,
        sub="sub-kennel-1",
        email="savannah@example.com",
        name="Amina Kamau",
    )
    headers = {"Authorization": f"Bearer {user_data['tokens']['access_token']}"}
    assert user_data["user"]["terms_accepted"] is False
    assert user_data["user"]["account_type"] == "individual"

    # Must check box (accepted=True)
    reject_terms = client.post(
        "/api/v1/users/me/accept-terms",
        headers=headers,
        json={"accepted": False},
    )
    assert reject_terms.status_code == 400

    # Kennel requires a kennel_name
    missing_kennel_name = client.post(
        "/api/v1/users/me/accept-terms",
        headers=headers,
        json={"accepted": True, "account_type": "kennel", "kennel_name": ""},
    )
    assert missing_kennel_name.status_code == 400

    # Accept Terms + set account_type to kennel
    ok_terms = client.post(
        "/api/v1/users/me/accept-terms",
        headers=headers,
        json={
            "accepted": True,
            "account_type": "kennel",
            "kennel_name": "Savannah Ridge Kennels",
        },
    )
    assert ok_terms.status_code == 200
    u = ok_terms.get_json()["data"]["user"]
    assert u["terms_accepted"] is True
    assert u["terms_accepted_at"] is not None
    assert u["terms_version"] == "2026-12"
    assert u["account_type"] == "kennel"
    assert u["kennel_name"] == "Savannah Ridge Kennels"

    # Register a dog under the kennel
    dog = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={"name": "Kibo", "dob": "2024-05", "vaccines": ["Rabies"]},
    ).get_json()["data"]["dog"]
    assert dog["owner"]["account_type"] == "kennel"
    assert dog["owner"]["kennel_name"] == "Savannah Ridge Kennels"
    assert dog["owner"]["display_name"] == "Amina Kamau"

    # Searching by kennel name finds the dog, and ?account_type=kennel filters it
    by_kennel_q = client.get("/api/v1/dogs?q=Savannah+Ridge").get_json()["data"]["dogs"]
    assert len(by_kennel_q) == 1
    assert by_kennel_q[0]["id"] == dog["id"]

    by_type = client.get("/api/v1/dogs?account_type=kennel").get_json()["data"]["dogs"]
    assert len(by_type) == 1

    by_ind = client.get("/api/v1/dogs?account_type=individual").get_json()["data"]["dogs"]
    assert len(by_ind) == 0

    # Switching back to individual clears kennel_name
    back_ind = client.patch(
        "/api/v1/users/me",
        headers=headers,
        json={"account_type": "individual"},
    )
    assert back_ind.status_code == 200
    assert back_ind.get_json()["data"]["user"]["kennel_name"] is None

    # Delete account removes user and their dogs cleanly
    del_res = client.delete("/api/v1/users/me", headers=headers)
    assert del_res.status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
    assert client.get("/api/v1/dogs").get_json()["data"]["dogs"] == []




