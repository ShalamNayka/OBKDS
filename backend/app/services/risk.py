"""Risk scoring.

Each document gets a risk score from 0 to 100 that estimates how likely it is to
cause a wrong business decision. The score adds up transparent factors:

  open outdated statements   low 5 | medium 12 | high 20 | critical 30 points each
  open conflicts             same weights x 0.6 (x 0.1 for the newer document of the pair)
  dependents                 +6 per document that depends on/reuses it (max 24)
  sensitive area             +10 if finance/legal/compliance/... AND it has issues
  stale document             +8

Level: >= 70 critical, >= 45 high, >= 20 medium, otherwise low.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Conflict, Dependency, Document, OutdatedItem

WEIGHTS = {"low": 5, "medium": 12, "high": 20, "critical": 30}
SENSITIVE = ("finance", "legal", "compliance", "security", "pricing", "sales", "customer", "safety", "hr", "human")


@dataclass
class DocRisk:
    document: Document
    score: float = 0.0
    level: str = "low"
    outdated_count: int = 0
    conflict_count: int = 0
    dependent_count: int = 0
    factors: list[str] = field(default_factory=list)


def level_for(score: float) -> str:
    if score >= 70:
        return "critical"
    if score >= 45:
        return "high"
    if score >= 20:
        return "medium"
    return "low"


def compute_risks(db: Session) -> list[DocRisk]:
    docs = list(db.scalars(select(Document)))
    risks = {d.id: DocRisk(d) for d in docs}
    outdated = db.scalars(select(OutdatedItem).where(OutdatedItem.status == "open")).all()
    conflicts = db.scalars(select(Conflict).where(Conflict.status == "open")).all()
    deps = db.scalars(select(Dependency).where(Dependency.relation_type != "similar_topic")).all()

    stale: set[int] = set()
    for item in outdated:
        r = risks.get(item.document_id)
        if r is None:
            continue
        if item.detection_method == "stale_document":
            stale.add(item.document_id)
            continue
        r.outdated_count += 1
        r.score += WEIGHTS[item.severity]
    for c in conflicts:
        ra, rb = risks.get(c.document_a_id), risks.get(c.document_b_id)
        if not ra or not rb:
            continue
        date_a, date_b = ra.document.reference_date, rb.document.reference_date
        for r, own, other in ((ra, date_a, date_b), (rb, date_b, date_a)):
            r.conflict_count += 1
            # The newer document is the likely source of truth, so it carries little risk;
            # the older one (or both, when dates are equal) carries most of it.
            r.score += WEIGHTS[c.severity] * (0.1 if own > other else 0.6)
    for d in deps:
        r = risks.get(d.target_document_id)
        if r:
            r.dependent_count += 1

    for r in risks.values():
        doc = r.document
        if r.outdated_count:
            r.factors.append(f"{r.outdated_count} open outdated statement(s)")
        if r.conflict_count:
            r.factors.append(f"{r.conflict_count} open conflict(s) with other documents")
        has_issues = bool(r.outdated_count or r.conflict_count)
        if r.dependent_count and has_issues:
            bonus = min(24, r.dependent_count * 6)
            r.score += bonus
            r.factors.append(f"{r.dependent_count} document(s) depend on or reuse this content")
        area = f"{doc.department} {doc.category}".lower()
        if has_issues and any(w in area for w in SENSITIVE):
            r.score += 10
            r.factors.append(f"Sensitive business area ({doc.department})")
        if doc.id in stale:
            r.score += 8
            r.factors.append("Not reviewed within the review period")
        if doc.status == "archived":
            r.score = 0
            r.factors = ["Archived - not in active use"]
        r.score = round(min(100.0, r.score), 1)
        r.level = level_for(r.score)
        if not r.factors:
            r.factors.append("No open issues")
    return sorted(risks.values(), key=lambda x: x.score, reverse=True)


def recompute_all_risks(db: Session) -> list[DocRisk]:
    risks = compute_risks(db)
    for r in risks:
        r.document.risk_score = r.score
        r.document.risk_level = r.level
    db.flush()
    return risks
