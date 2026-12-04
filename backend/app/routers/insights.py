"""Dashboard statistics, dependency graph/impact and risk overview."""
from collections import deque
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from ..deps import CurrentUser, DbSession
from ..models import AuditLog, Conflict, CorrectiveAction, Dependency, Document, OutdatedItem
from ..schemas import (
    DashboardStats,
    DepartmentRisk,
    DeptCount,
    DocumentRisk,
    GraphEdge,
    GraphNode,
    GraphOut,
    ImpactItem,
    ImpactOut,
    LevelCount,
    RiskOverview,
    TopRiskDoc,
    TrendPoint,
)
from ..services.risk import compute_risks
from ..services.serializers import audit_out

router = APIRouter(tags=["insights"])


def _as_date(value: datetime) -> date:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).date()


@router.get("/api/dashboard/stats", response_model=DashboardStats)
def dashboard_stats(db: DbSession, _: CurrentUser) -> DashboardStats:
    docs = db.scalars(select(Document)).all()
    active_docs = [d for d in docs if d.status != "archived"]
    open_outdated = db.scalars(select(OutdatedItem).where(OutdatedItem.status == "open")).all()
    open_conflicts = db.scalars(select(Conflict).where(Conflict.status == "open")).all()
    open_actions = db.scalar(
        select(func.count()).select_from(CorrectiveAction).where(CorrectiveAction.status != "completed")
    ) or 0

    by_dept: dict[str, int] = {}
    for d in docs:
        by_dept[d.department] = by_dept.get(d.department, 0) + 1

    today = datetime.now(timezone.utc).date()
    days = [today - timedelta(days=i) for i in range(13, -1, -1)]
    all_outdated = db.scalars(select(OutdatedItem.detected_at)).all()
    all_conflicts = db.scalars(select(Conflict.detected_at)).all()
    trend = []
    for day in days:
        trend.append(TrendPoint(
            date=day.isoformat(),
            outdated=sum(1 for t in all_outdated if _as_date(t) == day),
            conflicts=sum(1 for t in all_conflicts if _as_date(t) == day),
        ))

    levels = ["low", "medium", "high", "critical"]
    distribution = [LevelCount(level=lv, count=sum(1 for d in active_docs if d.risk_level == lv)) for lv in levels]  # type: ignore[arg-type]

    # Knowledge health: 100 = no risk. Penalise average risk and share of documents with issues.
    if active_docs:
        avg_risk = sum(d.risk_score for d in active_docs) / len(active_docs)
        affected = len({o.document_id for o in open_outdated} | {c.document_a_id for c in open_conflicts}
                       | {c.document_b_id for c in open_conflicts})
        health = max(0.0, 100 - avg_risk * 0.7 - (affected / len(active_docs)) * 30)
    else:
        health = 100.0

    top = sorted(active_docs, key=lambda d: d.risk_score, reverse=True)[:5]
    recent = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(10)).all()
    return DashboardStats(
        total_documents=len(docs),
        processed_documents=sum(1 for d in docs if d.processed),
        outdated_count=len(open_outdated),
        conflict_count=len(open_conflicts),
        open_actions=open_actions,
        high_risk_documents=sum(1 for d in active_docs if d.risk_level in ("high", "critical")),
        knowledge_health_score=round(health, 1),
        documents_by_department=[DeptCount(department=k, count=v) for k, v in sorted(by_dept.items())],
        findings_trend=trend,
        risk_distribution=distribution,
        top_risk_documents=[
            TopRiskDoc(id=d.id, title=d.title, department=d.department, risk_score=d.risk_score,
                       risk_level=d.risk_level)  # type: ignore[arg-type]
            for d in top if d.risk_score > 0
        ],
        recent_activity=[audit_out(a) for a in recent],
    )


@router.get("/api/dependencies/graph", response_model=GraphOut)
def dependency_graph(db: DbSession, _: CurrentUser) -> GraphOut:
    docs = db.scalars(select(Document)).all()
    outdated_counts = dict(
        db.execute(
            select(OutdatedItem.document_id, func.count()).where(OutdatedItem.status == "open")
            .group_by(OutdatedItem.document_id)
        ).all()
    )
    edges = db.scalars(select(Dependency)).all()
    return GraphOut(
        nodes=[GraphNode(id=d.id, title=d.title, department=d.department, status=d.status,  # type: ignore[arg-type]
                         risk_level=d.risk_level, outdated_count=outdated_counts.get(d.id, 0))  # type: ignore[arg-type]
               for d in docs],
        edges=[GraphEdge(id=e.id, source=e.source_document_id, target=e.target_document_id,
                         relation_type=e.relation_type, strength=e.strength) for e in edges],
    )


@router.get("/api/dependencies/impact/{document_id}", response_model=ImpactOut)
def impact_analysis(document_id: int, db: DbSession, _: CurrentUser) -> ImpactOut:
    """Breadth-first search: which documents are affected if this one is wrong?

    - 'references' / 'reuses_content' edges point from the dependent document to
      the source, so we walk them backwards (up to 3 levels deep).
    - 'similar_topic' edges are treated as undirected but only one level deep.
    """
    if not db.get(Document, document_id):
        raise HTTPException(404, "Document not found")
    docs = {d.id: d for d in db.scalars(select(Document))}
    edges = db.scalars(select(Dependency)).all()
    dependents: dict[int, list[tuple[int, str]]] = {}
    for e in edges:
        if e.relation_type == "similar_topic":
            dependents.setdefault(e.target_document_id, []).append((e.source_document_id, e.relation_type))
            dependents.setdefault(e.source_document_id, []).append((e.target_document_id, e.relation_type))
        else:
            dependents.setdefault(e.target_document_id, []).append((e.source_document_id, e.relation_type))

    affected: list[ImpactItem] = []
    seen = {document_id}
    queue: deque[tuple[int, int]] = deque([(document_id, 0)])
    while queue:
        current, depth = queue.popleft()
        if depth >= 3:
            continue
        for neighbour, relation in dependents.get(current, []):
            if neighbour in seen or (relation == "similar_topic" and depth > 0):
                continue
            seen.add(neighbour)
            doc = docs[neighbour]
            affected.append(ImpactItem(id=doc.id, title=doc.title, department=doc.department,
                                       relation_type=relation, depth=depth + 1))
            queue.append((neighbour, depth + 1))
    return ImpactOut(document_id=document_id, affected=affected)


@router.get("/api/risk/overview", response_model=RiskOverview)
def risk_overview(db: DbSession, _: CurrentUser) -> RiskOverview:
    risks = [r for r in compute_risks(db) if r.document.status != "archived"]
    dept: dict[str, list] = {}
    for r in risks:
        dept.setdefault(r.document.department, []).append(r)
    by_department = [
        DepartmentRisk(
            department=name,
            score=round(sum(r.score for r in items) / len(items), 1),
            documents=len(items),
            findings=sum(r.outdated_count + r.conflict_count for r in items),
        )
        for name, items in dept.items()
    ]
    by_department.sort(key=lambda d: d.score, reverse=True)
    overall = round(sum(r.score for r in risks) / len(risks), 1) if risks else 0.0
    return RiskOverview(
        overall_score=overall,
        by_department=by_department,
        documents=[
            DocumentRisk(id=r.document.id, title=r.document.title, department=r.document.department,
                         risk_score=r.score, risk_level=r.level, outdated_count=r.outdated_count,  # type: ignore[arg-type]
                         conflict_count=r.conflict_count, dependent_count=r.dependent_count, factors=r.factors)
            for r in risks
        ],
    )
