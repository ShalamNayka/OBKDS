""""Keep me signed in on this device": refresh-token cookie sessions."""
from datetime import timedelta, timezone

from sqlalchemy import select, update

from app.database import SessionLocal
from app.models import RefreshToken, User, utcnow
from app.security import hash_refresh_token

COOKIE = "obkds_refresh"
LOGIN = {"email": "admin@test.com", "password": "Admin@123"}


def _set_cookie_header(resp) -> str:
    header = resp.headers.get("set-cookie", "")
    assert header.startswith(f"{COOKIE}="), header
    return header


def _only_session() -> RefreshToken:
    with SessionLocal() as db:
        rows = db.scalars(select(RefreshToken)).all()
        assert len(rows) == 1
        return rows[0]


def _hours_left(record: RefreshToken) -> float:
    expires = record.expires_at.replace(tzinfo=timezone.utc) if record.expires_at.tzinfo is None else record.expires_at
    return (expires - utcnow()).total_seconds() / 3600


def test_unchecked_login_uses_a_browser_session_cookie_for_12_hours(client):
    resp = client.post("/api/auth/login", json=LOGIN)
    assert resp.status_code == 200
    header = _set_cookie_header(resp).lower()
    assert "httponly" in header and "samesite=strict" in header and "path=/api/auth" in header
    assert "max-age" not in header and "expires" not in header  # deleted when the browser closes
    record = _only_session()
    assert record.remember is False
    assert 11.9 < _hours_left(record) <= 12
    # the password and the refresh token itself are never stored
    assert client.cookies.get(COOKIE) not in (record.token_hash, None)
    assert record.token_hash == hash_refresh_token(client.cookies.get(COOKIE))


def test_checked_login_keeps_the_user_signed_in_for_30_days(client):
    resp = client.post("/api/auth/login", json={**LOGIN, "remember_me": True})
    assert resp.status_code == 200
    header = _set_cookie_header(resp).lower()
    assert "max-age=2592000" in header and "httponly" in header  # 30 days, survives restarts
    record = _only_session()
    assert record.remember is True
    assert 29.9 * 24 < _hours_left(record) <= 30 * 24


def test_refresh_returns_a_new_access_token_and_rotates_the_cookie(client):
    client.post("/api/auth/login", json={**LOGIN, "remember_me": True})
    old = client.cookies.get(COOKIE)
    resp = client.post("/api/auth/refresh")
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["user"]["email"] == "admin@test.com"
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"}).status_code == 200
    new = client.cookies.get(COOKIE)
    assert new and new != old
    assert "max-age" in resp.headers["set-cookie"].lower()  # still a "remember me" session

    # the old (rotated) cookie no longer works
    client.cookies.clear()
    stolen = client.post("/api/auth/refresh", headers={"Cookie": f"{COOKIE}={old}"})
    assert stolen.status_code == 401


def test_refresh_without_or_with_an_unknown_cookie_is_rejected(client):
    assert client.post("/api/auth/refresh").status_code == 401
    resp = client.post("/api/auth/refresh", headers={"Cookie": f"{COOKIE}=made-up"})
    assert resp.status_code == 401
    assert resp.json()["detail"] == "Session expired. Please log in again."


def test_logout_revokes_the_session_and_clears_the_cookie(client):
    client.post("/api/auth/login", json={**LOGIN, "remember_me": True})
    token = client.cookies.get(COOKIE)
    resp = client.post("/api/auth/logout")
    assert resp.status_code == 200
    assert client.cookies.get(COOKIE) is None
    assert _only_session().revoked_at is not None
    replay = client.post("/api/auth/refresh", headers={"Cookie": f"{COOKIE}={token}"})
    assert replay.status_code == 401


def test_expired_session_cannot_be_refreshed(client):
    client.post("/api/auth/login", json={**LOGIN, "remember_me": True})
    with SessionLocal() as db:
        db.execute(update(RefreshToken).values(expires_at=utcnow() - timedelta(minutes=1)))
        db.commit()
    assert client.post("/api/auth/refresh").status_code == 401


def test_deactivated_user_cannot_refresh(client):
    client.post("/api/auth/login", json={**LOGIN, "remember_me": True})
    with SessionLocal() as db:
        db.execute(update(User).where(User.email == "admin@test.com").values(is_active=False))
        db.commit()
    assert client.post("/api/auth/refresh").status_code == 401


def test_registration_starts_a_normal_session(client):
    resp = client.post("/api/auth/register", json={"full_name": "Jane Smith", "email": "jane@example.com",
                                                     "password": "Secret@123"})
    assert resp.status_code == 201, resp.text
    assert "max-age" not in _set_cookie_header(resp).lower()
    assert client.post("/api/auth/refresh").status_code == 200
