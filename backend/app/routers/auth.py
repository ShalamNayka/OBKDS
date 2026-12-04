"""Registration, login, sessions (refresh / logout) and the current user's profile."""
from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import func, select

from ..deps import CurrentUser, DbSession
from ..models import User, utcnow
from ..schemas import LoginIn, Message, PasswordChange, ProfileUpdate, RegisterIn, TokenOut, UserOut
from ..security import create_access_token, hash_password, verify_password
from ..services.common import log_action
from ..services.sessions import clear_cookie, end_session, rotate_session, start_session
from ..services.sessions import settings as auth_settings

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _token_response(user: User) -> TokenOut:
    return TokenOut(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, response: Response, db: DbSession) -> TokenOut:
    email = body.email.lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = User(
        email=email, full_name=body.full_name.strip(), hashed_password=hash_password(body.password),
        department=body.department, role="analyst", last_login=utcnow(),
    )
    db.add(user)
    db.flush()
    log_action(db, user, "register", "user", user.id, {"email": email})
    start_session(db, user, response, remember=False)
    db.commit()
    return _token_response(user)


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, response: Response, db: DbSession) -> TokenOut:
    user = db.scalar(select(User).where(func.lower(User.email) == body.email.lower()))
    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account has been deactivated")
    user.last_login = utcnow()
    log_action(db, user, "login", "user", user.id, {"remember_me": body.remember_me})
    start_session(db, user, response, remember=body.remember_me)
    db.commit()
    return _token_response(user)


@router.post("/refresh", response_model=TokenOut)
def refresh(request: Request, response: Response, db: DbSession):
    """Swap the HttpOnly refresh cookie for a new access token (and a new cookie)."""
    user = rotate_session(db, request.cookies.get(auth_settings.refresh_cookie_name), response)
    if user is None:
        db.rollback()
        expired = JSONResponse({"detail": "Session expired. Please log in again."}, status_code=status.HTTP_401_UNAUTHORIZED)
        clear_cookie(expired)
        return expired
    db.commit()
    return _token_response(user)


@router.post("/logout", response_model=Message)
def logout(request: Request, response: Response, db: DbSession) -> Message:
    """Revoke this browser's session. Works even if the access token has already expired."""
    end_session(db, request.cookies.get(auth_settings.refresh_cookie_name), response)
    db.commit()
    return Message(message="Logged out")


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user


@router.put("/me", response_model=UserOut)
def update_me(body: ProfileUpdate, user: CurrentUser, db: DbSession) -> User:
    if body.full_name is not None:
        user.full_name = body.full_name.strip()
    if body.department is not None:
        user.department = body.department.strip() or None
    log_action(db, user, "update_profile", "user", user.id)
    db.commit()
    return user


@router.post("/change-password", response_model=Message)
def change_password(body: PasswordChange, user: CurrentUser, db: DbSession) -> Message:
    if not verify_password(body.current_password, user.hashed_password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    user.hashed_password = hash_password(body.new_password)
    log_action(db, user, "change_password", "user", user.id)
    db.commit()
    return Message(message="Password updated successfully")
