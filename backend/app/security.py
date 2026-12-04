"""Password hashing and JWT tokens.

- Passwords are never stored in plain text. bcrypt turns them into a salted hash.
- After login the server issues a JWT (JSON Web Token): a signed string that
  contains the user id and an expiry time. The frontend sends it back on every
  request, and the server verifies the signature to know who is calling.
- The access token is short-lived. A separate refresh token (random value in an
  HttpOnly cookie, stored hashed in the database) renews it - see services/sessions.py.
"""
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from .config import get_settings

settings = get_settings()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {"sub": str(user_id), "exp": expire}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def new_refresh_token() -> str:
    """A long random value (not a JWT) used only to renew the access token."""
    return secrets.token_urlsafe(32)


def hash_refresh_token(token: str) -> str:
    """Only this SHA-256 hash is stored, so a database leak does not reveal usable tokens."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def decode_access_token(token: str) -> int | None:
    """Return the user id inside a valid token, or None if invalid/expired."""
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
