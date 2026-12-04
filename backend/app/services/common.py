"""Small shared services: audit logging, notifications and organisation settings."""
from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import AppSetting, AuditLog, Notification, User
from ..schemas import AppSettingsSchema


def log_action(
    db: Session,
    user: User | None,
    action: str,
    entity_type: str,
    entity_id: int | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    """Record who did what. The caller commits the session."""
    db.add(
        AuditLog(
            user_id=user.id if user else None,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details or {},
        )
    )


def notify(
    db: Session, user_ids: set[int], title: str, message: str, type_: str = "info", link: str | None = None
) -> None:
    for uid in user_ids:
        db.add(Notification(user_id=uid, title=title, message=message, type=type_, link=link))


def manager_ids(db: Session) -> set[int]:
    rows = db.scalars(select(User.id).where(User.role.in_(["admin", "manager"]), User.is_active.is_(True)))
    return set(rows)


def get_app_settings(db: Session) -> AppSettingsSchema:
    stored = {row.key: row.value for row in db.scalars(select(AppSetting))}
    return AppSettingsSchema(**stored)


def save_app_settings(db: Session, values: AppSettingsSchema) -> AppSettingsSchema:
    for key, value in values.model_dump().items():
        row = db.get(AppSetting, key)
        if row:
            row.value = value
        else:
            db.add(AppSetting(key=key, value=value))
    return values
