"""Outdated information and conflict findings."""
from fastapi import APIRouter, HTTPException, status
from sqlalchemy import or_, select

from ..deps import CurrentUser, DbSession, EditorUser
from ..models import Conflict, OutdatedItem
from ..schemas import ConflictOut, OutdatedItemOut, StatusUpdate
from ..services.analyzer import SEVERITY_ORDER, refresh_after_status_change
from ..services.common import log_action
from ..services.serializers import conflict_out, outdated_out

router = APIRouter(tags=["findings"])
ACTION_NAMES = {"resolved": "resolve", "dismissed": "dismiss", "open": "reopen"}  # audit log action names


def _sort_key(severity: str, detected_at: object) -> tuple[int, str]:
    return (-SEVERITY_ORDER.get(severity, 0), str(detected_at))


@router.get("/api/outdated", response_model=list[OutdatedItemOut])
def list_outdated(
    db: DbSession, _: CurrentUser, severity: str | None = None, document_id: int | None = None,
    status: str | None = None,  # noqa: A002 - matches the query param name
) -> list[OutdatedItemOut]:
    q = select(OutdatedItem)
    if status:
        q = q.where(OutdatedItem.status == status)
    if severity:
        q = q.where(OutdatedItem.severity == severity)
    if document_id:
        q = q.where(or_(OutdatedItem.document_id == document_id, OutdatedItem.newer_document_id == document_id))
    items = sorted(db.scalars(q), key=lambda o: _sort_key(o.severity, o.detected_at))
    return [outdated_out(o) for o in items]


@router.patch("/api/outdated/{item_id}", response_model=OutdatedItemOut)
def update_outdated(item_id: int, body: StatusUpdate, db: DbSession, user: EditorUser) -> OutdatedItemOut:
    item = db.get(OutdatedItem, item_id)
    if not item:
        raise HTTPException(404, "Outdated item not found")
    item.status = body.status
    log_action(db, user, ACTION_NAMES[body.status], "outdated_item", item.id, {"document": item.document.title})
    db.flush()
    refresh_after_status_change(db)
    db.commit()
    return outdated_out(item)


@router.get("/api/conflicts", response_model=list[ConflictOut])
def list_conflicts(
    db: DbSession, _: CurrentUser, severity: str | None = None, document_id: int | None = None,
    status: str | None = None,  # noqa: A002
) -> list[ConflictOut]:
    q = select(Conflict)
    if status:
        q = q.where(Conflict.status == status)
    if severity:
        q = q.where(Conflict.severity == severity)
    if document_id:
        q = q.where(or_(Conflict.document_a_id == document_id, Conflict.document_b_id == document_id))
    items = sorted(db.scalars(q), key=lambda c: _sort_key(c.severity, c.detected_at))
    return [conflict_out(c) for c in items]


@router.patch("/api/conflicts/{conflict_id}", response_model=ConflictOut)
def update_conflict(conflict_id: int, body: StatusUpdate, db: DbSession, user: EditorUser) -> ConflictOut:
    conflict = db.get(Conflict, conflict_id)
    if not conflict:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conflict not found")
    conflict.status = body.status
    log_action(db, user, ACTION_NAMES[body.status], "conflict", conflict.id)
    db.flush()
    refresh_after_status_change(db)
    db.commit()
    return conflict_out(conflict)
