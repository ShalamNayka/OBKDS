"""Corrective actions, notifications and audit logs."""
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import func, select, update

from ..deps import CurrentUser, DbSession, EditorUser, ManagerUser
from ..models import AuditLog, CorrectiveAction, Document, Notification, User, utcnow
from ..schemas import ActionCreate, ActionOut, ActionUpdate, AuditLogOut, NotificationOut, Paginated
from ..services.common import log_action, notify
from ..services.serializers import action_out, audit_out

router = APIRouter(tags=["workflow"])

PRIORITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}


# ------------------------------------------------------------- corrective actions
@router.get("/api/actions", response_model=list[ActionOut])
def list_actions(db: DbSession, _: CurrentUser, status: str | None = None) -> list[ActionOut]:  # noqa: A002
    q = select(CorrectiveAction)
    if status:
        q = q.where(CorrectiveAction.status == status)
    actions = sorted(db.scalars(q), key=lambda a: (PRIORITY_ORDER.get(a.priority, 9), a.id))
    return [action_out(a) for a in actions]


def _check_refs(db: DbSession, document_id: int | None, assigned_to_id: int | None) -> None:
    if document_id is not None and not db.get(Document, document_id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Document does not exist")
    if assigned_to_id is not None and not db.get(User, assigned_to_id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Assignee does not exist")


@router.post("/api/actions", response_model=ActionOut, status_code=status.HTTP_201_CREATED)
def create_action(body: ActionCreate, db: DbSession, user: EditorUser) -> ActionOut:
    _check_refs(db, body.document_id, body.assigned_to_id)
    action = CorrectiveAction(**body.model_dump(), source_type="manual")
    db.add(action)
    db.flush()
    if action.assigned_to_id and action.assigned_to_id != user.id:
        notify(db, {action.assigned_to_id}, "New corrective action assigned",
               f"{user.full_name} assigned you: {action.title}", "info", "/app/actions")
    log_action(db, user, "create", "corrective_action", action.id, {"title": action.title})
    db.commit()
    return action_out(action)


@router.patch("/api/actions/{action_id}", response_model=ActionOut)
def update_action(action_id: int, body: ActionUpdate, db: DbSession, user: EditorUser) -> ActionOut:
    action = db.get(CorrectiveAction, action_id)
    if not action:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Action not found")
    changes = body.model_dump(exclude_unset=True)
    _check_refs(db, None, changes.get("assigned_to_id"))
    previous_assignee = action.assigned_to_id
    for key, value in changes.items():
        setattr(action, key, value)
    if "status" in changes:
        action.completed_at = utcnow() if action.status == "completed" else None
    if action.assigned_to_id and action.assigned_to_id != previous_assignee and action.assigned_to_id != user.id:
        notify(db, {action.assigned_to_id}, "Corrective action assigned to you", action.title, "info", "/app/actions")
    log_action(db, user, "update", "corrective_action", action.id, {k: str(v) for k, v in changes.items()})
    db.commit()
    return action_out(action)


@router.delete("/api/actions/{action_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_action(action_id: int, db: DbSession, user: ManagerUser) -> Response:
    action = db.get(CorrectiveAction, action_id)
    if not action:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Action not found")
    log_action(db, user, "delete", "corrective_action", action.id, {"title": action.title})
    db.delete(action)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------- notifications
@router.get("/api/notifications", response_model=list[NotificationOut])
def list_notifications(db: DbSession, user: CurrentUser) -> list[Notification]:
    return list(db.scalars(
        select(Notification).where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc()).limit(100)
    ))


@router.get("/api/notifications/unread-count")
def unread_count(db: DbSession, user: CurrentUser) -> dict[str, int]:
    count = db.scalar(select(func.count()).select_from(Notification)
                      .where(Notification.user_id == user.id, Notification.is_read.is_(False))) or 0
    return {"count": count}


@router.post("/api/notifications/read-all")
def mark_all_read(db: DbSession, user: CurrentUser) -> dict[str, int]:
    result = db.execute(update(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))
                        .values(is_read=True))
    db.commit()
    return {"updated": result.rowcount or 0}  # type: ignore[attr-defined]


@router.post("/api/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_read(notification_id: int, db: DbSession, user: CurrentUser) -> Notification:
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    n.is_read = True
    db.commit()
    return n


# ------------------------------------------------------------- audit logs
@router.get("/api/audit-logs", response_model=Paginated[AuditLogOut])
def list_audit_logs(
    db: DbSession,
    _: ManagerUser,
    action: str | None = None,
    entity_type: str | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 50,
) -> Paginated[AuditLogOut]:
    q = select(AuditLog)
    if action:
        q = q.where(AuditLog.action == action)
    if entity_type:
        q = q.where(AuditLog.entity_type == entity_type)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    logs = db.scalars(q.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
                      .offset((page - 1) * page_size).limit(page_size)).all()
    return Paginated(items=[audit_out(log) for log in logs], total=total, page=page, page_size=page_size)
