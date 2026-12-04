"""Sign-in sessions and the "Keep me signed in on this device" option.

How it works:
- Login returns a short-lived JWT access token (15 min). The browser keeps it only in memory.
- Login also sets a refresh token in an HttpOnly cookie. JavaScript cannot read it,
  and it is sent only to /api/auth. The database stores only its SHA-256 hash.
    * remember_me = False: a session cookie (gone when the browser closes), valid for at most 12 hours.
    * remember_me = True: a persistent cookie, valid for 30 days, which survives browser restarts.
- POST /api/auth/refresh swaps the cookie for a new access token and a NEW refresh token
  (rotation). The old token is revoked. The session's end date never moves.
- Logout revokes the token in the database and deletes the cookie.
"""
from datetime import datetime, timedelta, timezone

from fastapi import Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import RefreshToken, User, utcnow
from ..security import hash_refresh_token, new_refresh_token

settings = get_settings()
COOKIE_PATH = "/api/auth"  # the cookie is never sent to the other API endpoints


def _aware(dt: datetime) -> datetime:
    # SQLite (tests) returns naive datetimes; PostgreSQL returns timezone-aware ones.
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _issue(db: Session, user_id: int, remember: bool, expires_at: datetime, response: Response) -> None:
    raw = new_refresh_token()
    db.add(RefreshToken(user_id=user_id, token_hash=hash_refresh_token(raw), remember=remember, expires_at=expires_at))
    response.set_cookie(
        settings.refresh_cookie_name,
        raw,
        # no max_age -> a session cookie that the browser deletes when it closes
        max_age=max(round((expires_at - utcnow()).total_seconds()), 0) if remember else None,
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.refresh_cookie_secure,
        samesite="strict",
    )


def start_session(db: Session, user: User, response: Response, remember: bool) -> None:
    """Called after a successful login or registration."""
    now = utcnow()
    db.execute(delete(RefreshToken).where(RefreshToken.expires_at < now))  # tidy up finished sessions
    lifetime = timedelta(days=settings.remember_me_days) if remember else timedelta(hours=settings.session_expire_hours)
    _issue(db, user.id, remember, now + lifetime, response)


def rotate_session(db: Session, raw: str | None, response: Response) -> User | None:
    """Validate the cookie and replace it with a new one. Returns None if it is not valid."""
    if not raw:
        return None
    record = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw)))
    if record is None or record.revoked_at is not None or _aware(record.expires_at) <= utcnow():
        return None
    user = db.get(User, record.user_id)
    if user is None or not user.is_active:
        return None
    record.revoked_at = utcnow()
    _issue(db, user.id, record.remember, _aware(record.expires_at), response)
    return user


def end_session(db: Session, raw: str | None, response: Response) -> None:
    """Logout: revoke the token on the server and remove the cookie from the browser."""
    if raw:
        record = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw)))
        if record is not None and record.revoked_at is None:
            record.revoked_at = utcnow()
    clear_cookie(response)


def clear_cookie(response: Response) -> None:
    response.delete_cookie(
        settings.refresh_cookie_name, path=COOKIE_PATH, httponly=True,
        secure=settings.refresh_cookie_secure, samesite="strict",
    )
