"""Knowledge Explorer, AI assistant and global search."""
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import func, or_, select

from ..deps import CurrentUser, DbSession
from ..models import Conflict, Document, KnowledgeFact, OutdatedItem
from ..schemas import AskIn, AssistantAnswer, GlobalSearchOut, KnowledgeFactOut, SearchResult
from ..services.common import log_action
from ..services.search import answer_question, semantic_search
from ..services.serializers import conflict_out, documents_out, fact_out, outdated_out

router = APIRouter(tags=["knowledge"])


@router.get("/api/knowledge/facts", response_model=list[KnowledgeFactOut])
def list_facts(
    db: DbSession,
    _: CurrentUser,
    search: str | None = None,
    fact_type: str | None = None,
    department: str | None = None,
    document_id: int | None = None,
) -> list[KnowledgeFactOut]:
    q = select(KnowledgeFact).join(Document)
    if search:
        like = f"%{search.lower()}%"
        q = q.where(or_(func.lower(KnowledgeFact.sentence).like(like), func.lower(KnowledgeFact.subject).like(like)))
    if fact_type:
        q = q.where(KnowledgeFact.fact_type == fact_type)
    if department:
        q = q.where(Document.department == department)
    if document_id:
        q = q.where(KnowledgeFact.document_id == document_id)
    facts = db.scalars(q.order_by(KnowledgeFact.is_outdated.desc(), KnowledgeFact.id.desc()).limit(500)).all()
    return [fact_out(f) for f in facts]


@router.get("/api/knowledge/search", response_model=list[SearchResult])
def search_knowledge(
    db: DbSession, _: CurrentUser, q: Annotated[str, Query(min_length=2)], limit: Annotated[int, Query(ge=1, le=50)] = 10
) -> list[SearchResult]:
    return semantic_search(db, q, limit)


@router.post("/api/assistant/ask", response_model=AssistantAnswer)
def ask_assistant(body: AskIn, db: DbSession, user: CurrentUser) -> AssistantAnswer:
    answer = answer_question(db, body.question, [h[:1000] for h in body.history[-3:]])
    log_action(db, user, "ask_assistant", "assistant", None, {"question": body.question[:200]})
    db.commit()
    return answer


@router.get("/api/search", response_model=GlobalSearchOut)
def global_search(db: DbSession, _: CurrentUser, q: Annotated[str, Query(min_length=1)]) -> GlobalSearchOut:
    like = f"%{q.lower()}%"
    docs = db.scalars(
        select(Document).where(or_(func.lower(Document.title).like(like), func.lower(Document.department).like(like)))
        .limit(5)
    ).all()
    outdated = db.scalars(
        select(OutdatedItem).where(func.lower(OutdatedItem.statement).like(like)).limit(5)
    ).all()
    conflicts = db.scalars(
        select(Conflict).where(or_(func.lower(Conflict.statement_a).like(like), func.lower(Conflict.statement_b).like(like)))
        .limit(5)
    ).all()
    return GlobalSearchOut(
        documents=documents_out(db, docs),
        outdated=[outdated_out(o) for o in outdated],
        conflicts=[conflict_out(c) for c in conflicts],
    )
