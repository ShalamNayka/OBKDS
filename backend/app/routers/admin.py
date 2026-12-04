"""User management and organisation settings."""
from fastapi import APIRouter, HTTPException, status
from fastapi.responses import Response
from sqlalchemy import func, select

from ..deps import AdminUser, CurrentUser, DbSession
from ..models import User
from ..schemas import AppSettingsSchema, UserCreate, UserOut, UserUpdate
from ..security import hash_password
from ..services.common import get_app_settings, log_action, save_app_settings

router = APIRouter(tags=["admin"])


@router.get("/api/users", response_model=list[UserOut])
def list_users(db: DbSession, _: CurrentUser) -> list[User]:
    return list(db.scalars(select(User).order_by(User.full_name)))


@router.post("/api/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(body: UserCreate, db: DbSession, admin: AdminUser) -> User:
    email = body.email.lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = User(email=email, full_name=body.full_name.strip(), hashed_password=hash_password(body.password),
                role=body.role, department=body.department)
    db.add(user)
    db.flush()
    log_action(db, admin, "create", "user", user.id, {"email": email, "role": body.role})
    db.commit()
    return user


@router.patch("/api/users/{user_id}", response_model=UserOut)
def update_user(user_id: int, body: UserUpdate, db: DbSession, admin: AdminUser) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    changes = body.model_dump(exclude_unset=True)
    if user.id == admin.id and (changes.get("role", "admin") != "admin" or changes.get("is_active") is False):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot remove your own admin access")
    for key, value in changes.items():
        setattr(user, key, value)
    log_action(db, admin, "update", "user", user.id, {k: str(v) for k, v in changes.items()})
    db.commit()
    return user


@router.delete("/api/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, db: DbSession, admin: AdminUser) -> Response:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot delete your own account")
    log_action(db, admin, "delete", "user", user.id, {"email": user.email})
    db.delete(user)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/api/settings", response_model=AppSettingsSchema)
def read_settings(db: DbSession, _: CurrentUser) -> AppSettingsSchema:
    return get_app_settings(db)


@router.put("/api/settings", response_model=AppSettingsSchema)
def write_settings(body: AppSettingsSchema, db: DbSession, admin: AdminUser) -> AppSettingsSchema:
    save_app_settings(db, body)
    log_action(db, admin, "update", "settings", None, body.model_dump())
    db.commit()
    return body
