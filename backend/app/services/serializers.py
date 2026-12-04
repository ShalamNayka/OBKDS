"""Convert ORM objects into API response schemas.

Several responses include data from related tables (e.g. a finding includes the
document title), so we build them here in one place instead of in every router.
"""
from __future__ import annotations

from collections.abc import Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import (
    AuditLog,
    Conflict,
    CorrectiveAction,
    Document,
    DocumentChunk,
    KnowledgeFact,
    OutdatedItem,
)
from ..schemas import (
    ActionOut,
    AuditLogOut,
    ConflictOut,
    DocumentOut,
    KnowledgeFactOut,
    OutdatedItemOut,
    UserRef,
)


def documents_out(db: Session, docs: Sequence[Document]) -> list[DocumentOut]:
    ids = [d.id for d in docs]
    if not ids:
        return []
    chunk_counts = dict(
        db.execute(
            select(DocumentChunk.document_id, func.count()).where(DocumentChunk.document_id.in_(ids))
            .group_by(DocumentChunk.document_id)
        ).all()
    )
    outdated_counts = dict(
        db.execute(
            select(OutdatedItem.document_id, func.count())
            .where(OutdatedItem.document_id.in_(ids), OutdatedItem.status == "open")
            .group_by(OutdatedItem.document_id)
        ).all()
    )
    conflict_counts: dict[int, int] = {}
    for a, b in db.execute(
        select(Conflict.document_a_id, Conflict.document_b_id).where(Conflict.status == "open")
    ).all():
        conflict_counts[a] = conflict_counts.get(a, 0) + 1
        conflict_counts[b] = conflict_counts.get(b, 0) + 1
    return [
        DocumentOut(
            id=d.id, title=d.title, filename=d.filename, file_type=d.file_type, department=d.department,
            category=d.category, version=d.version, effective_date=d.effective_date, status=d.status,  # type: ignore[arg-type]
            source=d.source, word_count=d.word_count, chunk_count=chunk_counts.get(d.id, 0),
            risk_score=d.risk_score, risk_level=d.risk_level,  # type: ignore[arg-type]
            processed=d.processed, outdated_count=outdated_counts.get(d.id, 0),
            conflict_count=conflict_counts.get(d.id, 0),
            owner=UserRef(id=d.owner.id, full_name=d.owner.full_name) if d.owner else None,
            created_at=d.created_at, updated_at=d.updated_at,
        )
        for d in docs
    ]


def document_out(db: Session, doc: Document) -> DocumentOut:
    return documents_out(db, [doc])[0]


def outdated_out(o: OutdatedItem) -> OutdatedItemOut:
    return OutdatedItemOut(
        id=o.id, document_id=o.document_id, document_title=o.document.title, department=o.document.department,
        statement=o.statement, current_statement=o.current_statement, newer_document_id=o.newer_document_id,
        newer_document_title=o.newer_document.title if o.newer_document else None, reason=o.reason,
        detection_method=o.detection_method, confidence=o.confidence, severity=o.severity,  # type: ignore[arg-type]
        status=o.status, detected_at=o.detected_at,  # type: ignore[arg-type]
    )


def conflict_out(c: Conflict) -> ConflictOut:
    return ConflictOut(
        id=c.id, document_a_id=c.document_a_id, document_a_title=c.document_a.title,
        document_b_id=c.document_b_id, document_b_title=c.document_b.title, statement_a=c.statement_a,
        statement_b=c.statement_b, conflict_type=c.conflict_type, similarity=c.similarity,
        explanation=c.explanation, severity=c.severity, status=c.status, detected_at=c.detected_at,  # type: ignore[arg-type]
    )


def fact_out(f: KnowledgeFact) -> KnowledgeFactOut:
    return KnowledgeFactOut(
        id=f.id, document_id=f.document_id, document_title=f.document.title, department=f.document.department,
        fact_type=f.fact_type, subject=f.subject, value_text=f.value_text, value_numeric=f.value_numeric,
        unit=f.unit, sentence=f.sentence, is_outdated=f.is_outdated, effective_date=f.document.effective_date,
    )


def action_out(a: CorrectiveAction) -> ActionOut:
    return ActionOut(
        id=a.id, title=a.title, description=a.description, source_type=a.source_type, source_id=a.source_id,
        document_id=a.document_id, document_title=a.document.title if a.document else None,
        assigned_to=UserRef(id=a.assigned_to.id, full_name=a.assigned_to.full_name) if a.assigned_to else None,
        priority=a.priority, status=a.status, due_date=a.due_date,  # type: ignore[arg-type]
        created_at=a.created_at, completed_at=a.completed_at,
    )


def audit_out(log: AuditLog) -> AuditLogOut:
    return AuditLogOut(
        id=log.id, user_name=log.user.full_name if log.user else "System", action=log.action,
        entity_type=log.entity_type, entity_id=log.entity_id, details=log.details or {}, created_at=log.created_at,
    )
