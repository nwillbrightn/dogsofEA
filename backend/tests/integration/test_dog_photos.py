from __future__ import annotations

import io
import random
from PIL import Image

from app.services.google_oauth_service import GoogleIdentity, GoogleOAuthService


def _make_sample_jpeg(width: int = 1600, height: int = 1200, *, noisy: bool = True) -> bytes:
    """Create a realistic JPEG image in memory for testing original vs compressed output."""
    img = Image.new("RGB", (width, height))
    if noisy:
        rng = random.Random(42)
        # Create textured stripes/blocks so JPEG is large and WebP downscale compresses meaningfully
        pixels = [
            (
                (x * 7 + y * 3 + rng.randint(0, 35)) % 256,
                (x * 2 + y * 5 + rng.randint(0, 35)) % 256,
                (x * 5 + y * 2 + rng.randint(0, 35)) % 256,
            )
            for y in range(height)
            for x in range(width)
        ]
        img.putdata(pixels)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=95)
    return buf.getvalue()


def _login(client, monkeypatch, *, sub: str = "photo-owner-1", email: str = "photo1@example.com"):
    monkeypatch.setattr(
        GoogleOAuthService,
        "verify_id_token",
        classmethod(
            lambda cls, raw_id_token, expected_nonce=None: GoogleIdentity(
                sub=sub,
                email=email,
                email_verified=True,
                name="Photo Owner",
                given_name="Photo",
                family_name="Owner",
                picture=None,
                locale="en",
            )
        ),
    )
    res = client.post("/api/v1/auth/google/token", json={"id_token": "a.b.c"})
    assert res.status_code == 200
    token = res.get_json()["data"]["tokens"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_dog_photo_upload_keeps_original_and_generates_compressed_up_to_ten(
    client, monkeypatch, app
):
    headers = _login(client, monkeypatch)

    dog = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={"name": "Simba", "dob": "2024-03", "vaccines": ["Rabies"]},
    ).get_json()["data"]["dog"]

    jpeg_bytes = _make_sample_jpeg(1400, 1050, noisy=True)

    # Upload 2 photos initially
    res1 = client.post(
        f"/api/v1/dogs/{dog['id']}/photos",
        headers=headers,
        data={
            "photos": [
                (io.BytesIO(jpeg_bytes), "simba_1.jpg"),
                (io.BytesIO(jpeg_bytes), "simba_2.jpg"),
            ]
        },
        content_type="multipart/form-data",
    )
    assert res1.status_code == 201
    uploaded = res1.get_json()["data"]["uploaded_photos"]
    assert len(uploaded) == 2
    first_photo = uploaded[0]
    assert first_photo["is_primary"] is True
    assert first_photo["width"] == 1400
    assert first_photo["height"] == 1050
    # Original preserved lossless byte-for-byte; compressed WebP is much smaller
    assert first_photo["original_size_bytes"] == len(jpeg_bytes)
    assert first_photo["compressed_size_bytes"] < first_photo["original_size_bytes"]

    # Both endpoints serve cleanly
    comp_res = client.get(first_photo["compressed_url"])
    assert comp_res.status_code == 200
    assert comp_res.mimetype == "image/webp"
    assert "immutable" in comp_res.headers.get("Cache-Control", "")

    orig_res = client.get(first_photo["original_url"])
    assert orig_res.status_code == 200
    assert orig_res.mimetype == "image/jpeg"
    assert orig_res.data == jpeg_bytes

    # Upload 8 more (total 10 - allowed)
    small_jpg = _make_sample_jpeg(400, 300, noisy=False)
    res2 = client.post(
        f"/api/v1/dogs/{dog['id']}/photos",
        headers=headers,
        data={
            "photos": [
                (io.BytesIO(small_jpg), f"simba_{idx}.jpg")
                for idx in range(3, 11)
            ]
        },
        content_type="multipart/form-data",
    )
    assert res2.status_code == 201
    assert len(res2.get_json()["data"]["dog"]["photos"]) == 10

    # Attempting to upload an 11th photo must be rejected
    res11 = client.post(
        f"/api/v1/dogs/{dog['id']}/photos",
        headers=headers,
        data={"photos": [(io.BytesIO(small_jpg), "simba_11.jpg")]},
        content_type="multipart/form-data",
    )
    assert res11.status_code == 400
    assert "at most 10 photos" in res11.get_json()["error"]["message"]

    # Set 2nd photo as primary
    second_id = uploaded[1]["id"]
    prim_res = client.patch(
        f"/api/v1/dogs/{dog['id']}/photos/{second_id}/primary",
        headers=headers,
    )
    assert prim_res.status_code == 200
    photos_after_prim = prim_res.get_json()["data"]["dog"]["photos"]
    assert photos_after_prim[0]["id"] == second_id
    assert photos_after_prim[0]["is_primary"] is True

    # Another user cannot upload or delete photos on this dog
    other_headers = _login(client, monkeypatch, sub="photo-owner-2", email="photo2@example.com")
    forbid_del = client.delete(
        f"/api/v1/dogs/{dog['id']}/photos/{second_id}",
        headers=other_headers,
    )
    assert forbid_del.status_code == 403

    # Owner deletes current primary photo -> next photo becomes primary and file removed
    del_res = client.delete(
        f"/api/v1/dogs/{dog['id']}/photos/{second_id}",
        headers=headers,
    )
    assert del_res.status_code == 200
    remaining = del_res.get_json()["data"]["dog"]["photos"]
    assert len(remaining) == 9
    assert any(p["is_primary"] for p in remaining)
    assert client.get(f"/api/v1/dogs/photos/{second_id}/original").status_code == 404


def test_dog_photo_rejects_invalid_and_oversized_files(client, monkeypatch, app):
    headers = _login(client, monkeypatch, sub="photo-val-1", email="val1@example.com")
    dog = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={"name": "Zuri", "dob": "2025-01"},
    ).get_json()["data"]["dog"]

    # Non-image file rejected
    bad_file = client.post(
        f"/api/v1/dogs/{dog['id']}/photos",
        headers=headers,
        data={"photos": [(io.BytesIO(b"not an image at all"), "fake.jpg")]},
        content_type="multipart/form-data",
    )
    assert bad_file.status_code == 400

    # Oversized photo rejected (test with lowered cap so test stays instant)
    app.config["MAX_PHOTO_SIZE_BYTES"] = 1024
    big_jpg = _make_sample_jpeg(400, 300, noisy=False)
    assert len(big_jpg) > 1024
    too_big = client.post(
        f"/api/v1/dogs/{dog['id']}/photos",
        headers=headers,
        data={"photos": [(io.BytesIO(big_jpg), "huge.jpg")]},
        content_type="multipart/form-data",
    )
    assert too_big.status_code == 400
    assert "20 MB" in too_big.get_json()["error"]["message"]


def test_compressed_variant_is_strictly_under_1mb_even_for_dense_photos(
    client, monkeypatch, app
):
    headers = _login(client, monkeypatch, sub="photo-comp-1", email="comp1@example.com")
    dog = client.post(
        "/api/v1/dogs",
        headers=headers,
        json={"name": "Milo", "dob": "2024-09"},
    ).get_json()["data"]["dog"]

    # High-entropy random pixel image (> 1.5 MB JPEG) to stress-test compression budget
    rng = random.Random(7)
    dense = Image.frombytes("RGB", (1400, 1120), rng.randbytes(1400 * 1120 * 3))
    buf = io.BytesIO()
    dense.save(buf, format="JPEG", quality=96)
    dense_bytes = buf.getvalue()
    assert len(dense_bytes) > 1_000_000

    res = client.post(
        f"/api/v1/dogs/{dog['id']}/photos",
        headers=headers,
        data={"photos": [(io.BytesIO(dense_bytes), "dense_original.jpg")]},
        content_type="multipart/form-data",
    )
    assert res.status_code == 201
    photo = res.get_json()["data"]["uploaded_photos"][0]
    # Original quality preserved untouched (> 1 MB), compressed guaranteed strictly < 1 MB
    assert photo["original_size_bytes"] == len(dense_bytes)
    assert photo["compressed_size_bytes"] < 1_000_000

