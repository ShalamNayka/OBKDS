"""The AI analysis engine - the heart of OBKDS.

Pipeline for every document
---------------------------
1. INGEST    split text into sentences, create an embedding for each one and
             extract structured facts (money, %, durations, dates, counts).
2. COMPARE   for every pair of documents, compute the cosine similarity of all
             sentence pairs. Pairs above the similarity threshold talk about the
             same topic (e.g. "refund period").
3. DETECT    for those similar pairs apply rules:
               - numeric change : same fact type & unit but different value
                                  ("30 days" vs "14 days", "$50" vs "$75")
               - date change    : different dates for the same thing
               - policy change  : opposite polarity ("may" vs "may not")
             The pair becomes a CONFLICT. If the two documents have different
             effective dates, the statement in the OLDER document is marked as
             OUTDATED and the newer statement is shown as the current one.
   Plus single-document rules: explicit words such as "deprecated", dates that
   something was "valid until" which have already passed, and stale documents.
4. MAP       near-duplicate sentences mean one document reuses the other's
             content; title mentions mean a document references another; several
             similar sentences mean they share a topic -> dependency graph edges.
5. ACT       severity scoring, corrective actions, notifications, risk scores.

Re-running the analysis is safe: findings are matched by a "fingerprint" (a hash
of their content) so existing findings keep their id and status (e.g. resolved).
"""
from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass, field
from datetime import date, timedelta

import numpy as np
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from ..models import (
    Conflict,
    CorrectiveAction,
    Dependency,
    Document,
    DocumentChunk,
    KnowledgeFact,
    OutdatedItem,
    User,
)
from ..schemas import AnalysisResult, AppSettingsSchema
from . import nlp
from .common import get_app_settings, log_action, manager_ids, notify
from .embeddings import DIM, cosine_matrix, embed
from .risk import recompute_all_risks

SENSITIVE_AREAS = ("finance", "legal", "compliance", "security", "pricing", "sales", "customer", "safety", "hr", "human")
SEVERITY_ORDER = {"low": 0, "medium": 1, "high": 2, "critical": 3}


# ============================================================ 1. INGEST

def ingest_document(db: Session, doc: Document) -> int:
    """(Re)build chunks, embeddings and facts for one document. Returns chunk count."""
    db.execute(delete(KnowledgeFact).where(KnowledgeFact.document_id == doc.id))
    db.execute(delete(DocumentChunk).where(DocumentChunk.document_id == doc.id))
    db.flush()

    sentences = nlp.split_sentences(doc.content_text)
    vectors = embed([s.embedding_text for s in sentences])
    chunks: list[DocumentChunk] = []
    for idx, (sentence, vector) in enumerate(zip(sentences, vectors)):
        chunk = DocumentChunk(document_id=doc.id, chunk_index=idx, text=sentence.text, embedding=vector.tolist())
        db.add(chunk)
        chunks.append(chunk)
    db.flush()  # assigns chunk ids

    for chunk in chunks:
        for fact in nlp.extract_facts(chunk.text):
            db.add(
                KnowledgeFact(
                    document_id=doc.id,
                    chunk_id=chunk.id,
                    fact_type=fact.fact_type,
                    subject=fact.subject[:300],
                    value_text=fact.value_text[:100],
                    value_numeric=fact.value_numeric,
                    unit=fact.unit,
                    sentence=chunk.text,
                )
            )
    doc.word_count = len(doc.content_text.split())
    doc.processed = True
    db.flush()
    return len(chunks)


# ============================================================ in-memory index

@dataclass
class ChunkInfo:
    id: int
    text: str
    facts: list[nlp.Fact]
    keywords: set[str]
    polarity: int


@dataclass
class DocIndex:
    doc: Document
    chunks: list[ChunkInfo]
    matrix: np.ndarray


def build_index(db: Session, doc: Document) -> DocIndex:
    rows = db.scalars(
        select(DocumentChunk).where(DocumentChunk.document_id == doc.id).order_by(DocumentChunk.chunk_index)
    ).all()
    infos = [ChunkInfo(c.id, c.text, nlp.extract_facts(c.text), nlp.keywords(c.text), nlp.polarity(c.text)) for c in rows]
    vectors = [c.embedding for c in rows if c.embedding is not None]
    if rows and len(vectors) == len(rows):
        matrix = np.array(vectors, dtype=np.float32)
    else:
        matrix = np.zeros((0, DIM), np.float32)
        infos = []
    return DocIndex(doc, infos, matrix)


# ============================================================ candidates

def fingerprint(*parts: object) -> str:
    return hashlib.sha256("|".join(str(p) for p in parts).encode()).hexdigest()[:64]


@dataclass
class OutdatedCandidate:
    document_id: int
    chunk_id: int | None
    newer_document_id: int | None
    statement: str
    current_statement: str | None
    reason: str
    detection_method: str
    confidence: float
    severity: str

    @property
    def fingerprint(self) -> str:
        return fingerprint(self.detection_method, self.document_id, self.newer_document_id, self.statement, self.current_statement)


@dataclass
class ConflictCandidate:
    document_a_id: int
    document_b_id: int
    statement_a: str
    statement_b: str
    conflict_type: str
    similarity: float
    explanation: str
    severity: str

    @property
    def fingerprint(self) -> str:
        return fingerprint(self.document_a_id, self.document_b_id, self.statement_a, self.statement_b)


@dataclass
class DependencyCandidate:
    source: int
    target: int
    relation_type: str
    strength: float


@dataclass
class Findings:
    outdated: list[OutdatedCandidate] = field(default_factory=list)
    conflicts: list[ConflictCandidate] = field(default_factory=list)
    dependencies: list[DependencyCandidate] = field(default_factory=list)


# ============================================================ severity

def score_severity(method: str, doc: Document, fact_type: str | None = None, relative_change: float = 0.0) -> str:
    base = {
        "numeric_change": 0.55, "policy_change": 0.6, "date_change": 0.45,
        "explicit_marker": 0.45, "expired_date": 0.5, "stale_document": 0.2,
    }.get(method, 0.4)
    if fact_type in ("monetary", "percentage"):
        base += 0.15
    area = f"{doc.department} {doc.category}".lower()
    if any(word in area for word in SENSITIVE_AREAS):
        base += 0.15
    if relative_change >= 0.5:
        base += 0.1
    if base >= 0.85:
        return "critical"
    if base >= 0.65:
        return "high"
    if base >= 0.42:
        return "medium"
    return "low"


def _fmt_values(values: set[float], fact_type: str) -> str:
    if fact_type == "date":
        return ", ".join(date.fromordinal(int(v)).isoformat() for v in sorted(values))
    return ", ".join(f"{v:g}" for v in sorted(values))


# ============================================================ 2-4. COMPARE / DETECT / MAP

def _numeric_difference(a: ChunkInfo, b: ChunkInfo) -> tuple[str, str, float] | None:
    """Return (fact_type, description, relative_change) if the two sentences state
    different values of the same kind of fact, else None."""
    for fact_type in ("monetary", "percentage", "duration", "count", "date"):
        ga = nlp.comparable_values(a.facts, fact_type)
        gb = nlp.comparable_values(b.facts, fact_type)
        for unit in set(ga) & set(gb):
            if ga[unit] != gb[unit]:
                va, vb = max(ga[unit]), max(gb[unit])
                rel = abs(va - vb) / max(abs(va), abs(vb), 1e-9) if fact_type != "date" else 0.0
                label = unit if unit and fact_type != "date" else fact_type
                desc = f"{fact_type} value differs ({_fmt_values(ga[unit], fact_type)} vs {_fmt_values(gb[unit], fact_type)} {label})"
                return fact_type, desc, rel
    return None


def compare_pair(a: DocIndex, b: DocIndex, cfg: AppSettingsSchema) -> Findings:
    found = Findings()
    if not a.chunks or not b.chunks:
        return found
    sim = cosine_matrix(a.matrix, b.matrix)

    # ---- detect contradictions among similar sentence pairs
    raw: list[tuple[float, int, int, str, str, str | None, float]] = []
    reuse_pairs = 0
    topic_pairs: list[float] = []
    for i, j in zip(*np.where(sim >= cfg.similarity_threshold)):
        s = float(sim[i, j])
        ca, cb = a.chunks[i], b.chunks[j]
        topic_pairs.append(s)
        diff = _numeric_difference(ca, cb)
        # Near-identical wording with the same values and same polarity = reused content, not a conflict.
        if s >= cfg.duplicate_threshold and diff is None and ca.polarity == cb.polarity:
            reuse_pairs += 1
            continue
        overlap = nlp.jaccard(ca.keywords, cb.keywords)
        if diff and (overlap >= 0.2 or s >= 0.8):
            fact_type, desc, rel = diff
            kind = "date" if fact_type == "date" else "numeric"
            raw.append((s, i, j, kind, desc, fact_type, rel))
        elif not diff and ca.polarity != cb.polarity and s >= max(cfg.similarity_threshold, 0.7) and overlap >= 0.3:
            raw.append((s, i, j, "policy", "one statement allows/affirms what the other denies", None, 0.0))

    # Keep the best match for each sentence (greedy by similarity)
    raw.sort(key=lambda r: r[0], reverse=True)
    used_a: set[int] = set()
    used_b: set[int] = set()
    newer, older = (a, b) if a.doc.reference_date > b.doc.reference_date else (b, a)
    same_date = a.doc.reference_date == b.doc.reference_date
    # An external web page (integration) is a reference, not company policy: it may
    # disagree with an internal document, but it must never make internal policy "outdated".
    external_pair = a.doc.is_external_reference != b.doc.is_external_reference

    for s, i, j, kind, desc, fact_type, rel in raw:
        if i in used_a or j in used_b:
            continue
        used_a.add(i)
        used_b.add(j)
        ca, cb = a.chunks[i], b.chunks[j]
        overlap = nlp.jaccard(ca.keywords, cb.keywords)
        method = {"numeric": "numeric_change", "date": "date_change", "policy": "policy_change"}[kind]
        sev_a = score_severity(method, a.doc, fact_type, rel)
        sev_b = score_severity(method, b.doc, fact_type, rel)
        severity = max(sev_a, sev_b, key=lambda x: SEVERITY_ORDER[x])

        if external_pair:
            ext, internal = (a, b) if a.doc.is_external_reference else (b, a)
            explanation = (
                f"The external reference '{ext.doc.title}' and the internal document '{internal.doc.title}' "
                f"describe the same topic ({s:.0%} similar) but {desc}. External pages do not override internal "
                "policy - a reviewer should check whether the internal document needs updating."
            )
        elif same_date:
            explanation = (
                f"'{a.doc.title}' and '{b.doc.title}' describe the same topic ({s:.0%} similar) but {desc}. "
                "Both documents have the same effective date, so a reviewer must decide which statement is correct."
            )
        else:
            explanation = (
                f"'{a.doc.title}' and '{b.doc.title}' describe the same topic ({s:.0%} similar) but {desc}. "
                f"'{newer.doc.title}' is newer ({newer.doc.reference_date}) and likely supersedes "
                f"'{older.doc.title}' ({older.doc.reference_date})."
            )
        found.conflicts.append(
            ConflictCandidate(a.doc.id, b.doc.id, ca.text, cb.text, kind, round(s, 4), explanation, severity)
        )

        if not same_date and not external_pair:
            old_chunk, new_chunk = (ca, cb) if older is a else (cb, ca)
            confidence = min(0.99, 0.5 * s + 0.3 * min(1.0, overlap * 2) + 0.2)
            found.outdated.append(
                OutdatedCandidate(
                    document_id=older.doc.id,
                    chunk_id=old_chunk.id,
                    newer_document_id=newer.doc.id,
                    statement=old_chunk.text,
                    current_statement=new_chunk.text,
                    reason=(
                        f"Superseded by '{newer.doc.title}' (effective {newer.doc.reference_date}): {desc}."
                        if kind != "policy"
                        else f"Policy changed in '{newer.doc.title}' (effective {newer.doc.reference_date}): {desc}."
                    ),
                    detection_method=method,
                    confidence=round(confidence, 3),
                    severity=score_severity(method, older.doc, fact_type, rel),
                )
            )

    # ---- dependency edges
    later, earlier = (a, b) if a.doc.id > b.doc.id else (b, a)  # higher id = added later
    if reuse_pairs:
        strength = min(1.0, reuse_pairs / max(1, min(len(a.chunks), len(b.chunks))))
        found.dependencies.append(DependencyCandidate(later.doc.id, earlier.doc.id, "reuses_content", round(strength, 3)))
    elif len(topic_pairs) >= 2:
        top = sorted(topic_pairs, reverse=True)[:5]
        found.dependencies.append(
            DependencyCandidate(later.doc.id, earlier.doc.id, "similar_topic", round(float(np.mean(top)), 3))
        )
    for src, tgt in ((a, b), (b, a)):
        title = tgt.doc.title.strip().lower()
        if len(title) >= 8 and title in src.doc.content_text.lower():
            found.dependencies.append(DependencyCandidate(src.doc.id, tgt.doc.id, "references", 1.0))
    return found


def single_document_checks(index: DocIndex, cfg: AppSettingsSchema, today: date) -> list[OutdatedCandidate]:
    doc = index.doc
    results: list[OutdatedCandidate] = []
    for chunk in index.chunks:
        marker = nlp.find_explicit_markers(chunk.text)
        if marker:
            results.append(
                OutdatedCandidate(
                    doc.id, chunk.id, None, chunk.text, None,
                    f"The text itself says it is '{marker}'.", "explicit_marker", 0.9,
                    score_severity("explicit_marker", doc),
                )
            )
            continue
        expired = nlp.find_expired_dates(chunk.text, today)
        if expired:
            results.append(
                OutdatedCandidate(
                    doc.id, chunk.id, None, chunk.text, None,
                    f"This statement was only valid until {expired.isoformat()}, which has passed.",
                    "expired_date", 0.85, score_severity("expired_date", doc),
                )
            )
    age = (today - doc.reference_date).days
    if age > cfg.stale_after_days:
        results.append(
            OutdatedCandidate(
                doc.id, None, None,
                f"'{doc.title}' (version {doc.version}) has not been reviewed since {doc.reference_date}.",
                None,
                f"Document is {age // 365} year(s) old - older than the {cfg.stale_after_days}-day review policy.",
                "stale_document", 0.6, score_severity("stale_document", doc),
            )
        )
    return results


# ============================================================ 5. PERSIST / ACT

_DUE_DAYS = {"critical": 3, "high": 7, "medium": 14, "low": 30}


def _persist(
    db: Session, scope_ids: set[int] | None, findings: Findings, cfg: AppSettingsSchema, user: User | None
) -> tuple[int, int, int]:
    """Upsert findings by fingerprint. Returns (#new outdated, #new conflicts, #actions)."""
    today = date.today()

    # ---- outdated items
    q = select(OutdatedItem)
    if scope_ids is not None:
        q = q.where(or_(OutdatedItem.document_id.in_(scope_ids), OutdatedItem.newer_document_id.in_(scope_ids)))
    existing_out = {o.fingerprint: o for o in db.scalars(q)}
    seen: set[str] = set()
    new_outdated: list[OutdatedItem] = []
    for cand in findings.outdated:
        fp = cand.fingerprint
        if fp in seen:
            continue
        seen.add(fp)
        values = {k: v for k, v in cand.__dict__.items()}
        if fp in existing_out:
            for k, v in values.items():
                setattr(existing_out[fp], k, v)
        else:
            item = OutdatedItem(**values, fingerprint=fp, status="open")
            db.add(item)
            new_outdated.append(item)
    for fp, item in existing_out.items():
        if fp not in seen:
            db.delete(item)

    # ---- conflicts
    q2 = select(Conflict)
    if scope_ids is not None:
        q2 = q2.where(or_(Conflict.document_a_id.in_(scope_ids), Conflict.document_b_id.in_(scope_ids)))
    existing_conf = {c.fingerprint: c for c in db.scalars(q2)}
    seen_c: set[str] = set()
    new_conflicts: list[Conflict] = []
    for cand in findings.conflicts:
        fp = cand.fingerprint
        if fp in seen_c:
            continue
        seen_c.add(fp)
        values = {k: v for k, v in cand.__dict__.items()}
        if fp in existing_conf:
            for k, v in values.items():
                setattr(existing_conf[fp], k, v)
        else:
            conflict = Conflict(**values, fingerprint=fp, status="open")
            db.add(conflict)
            new_conflicts.append(conflict)
    for fp, conflict in existing_conf.items():
        if fp not in seen_c:
            db.delete(conflict)

    # ---- dependencies (always rebuilt for the scope)
    dq = delete(Dependency)
    if scope_ids is not None:
        dq = dq.where(or_(Dependency.source_document_id.in_(scope_ids), Dependency.target_document_id.in_(scope_ids)))
    db.execute(dq)
    seen_d: set[tuple[int, int, str]] = set()
    for dep in findings.dependencies:
        key = (dep.source, dep.target, dep.relation_type)
        if key not in seen_d:
            seen_d.add(key)
            db.add(Dependency(source_document_id=dep.source, target_document_id=dep.target,
                              relation_type=dep.relation_type, strength=dep.strength))
    db.flush()

    # ---- corrective actions for new findings
    docs = {d.id: d for d in db.scalars(select(Document))}
    actions = 0
    for item in new_outdated:
        if SEVERITY_ORDER[item.severity] < SEVERITY_ORDER["medium"]:
            continue
        doc = docs[item.document_id]
        if item.newer_document_id:
            newer = docs[item.newer_document_id]
            title = f"Update outdated statement in '{doc.title}'"
            desc = (f"Outdated: \"{item.statement}\"\nCurrent (from '{newer.title}'): \"{item.current_statement}\"\n"
                    f"Update the document or archive it if it is fully superseded.")
        else:
            title = f"Review '{doc.title}'"
            desc = f"{item.reason}\nStatement: \"{item.statement}\""
        db.add(CorrectiveAction(
            title=title[:300], description=desc, source_type="outdated", source_id=item.id,
            document_id=doc.id, assigned_to_id=doc.owner_id, priority=item.severity,
            due_date=today + timedelta(days=_DUE_DAYS[item.severity]),
        ))
        actions += 1
    for conflict in new_conflicts:
        doc_a, doc_b = docs[conflict.document_a_id], docs[conflict.document_b_id]
        external = doc_a.is_external_reference != doc_b.is_external_reference
        if doc_a.reference_date != doc_b.reference_date and not external:
            continue  # already covered by the outdated item's action
        db.add(CorrectiveAction(
            title=f"Resolve conflict between '{doc_a.title}' and '{doc_b.title}'"[:300],
            description=f"A: \"{conflict.statement_a}\"\nB: \"{conflict.statement_b}\"\n{conflict.explanation}",
            source_type="conflict", source_id=conflict.id, document_id=doc_a.id,
            assigned_to_id=doc_a.owner_id, priority=conflict.severity,
            due_date=today + timedelta(days=_DUE_DAYS[conflict.severity]),
        ))
        actions += 1

    # ---- notifications
    serious = [f for f in [*new_outdated, *new_conflicts] if SEVERITY_ORDER[f.severity] >= SEVERITY_ORDER["high"]]
    if serious and cfg.notify_on_critical:
        recipients = manager_ids(db)
        for f in serious:
            owner = docs[f.document_id if isinstance(f, OutdatedItem) else f.document_a_id].owner_id
            if owner:
                recipients.add(owner)
        n_out = sum(isinstance(f, OutdatedItem) for f in serious)
        n_conf = len(serious) - n_out
        has_critical = any(f.severity == "critical" for f in serious)
        notify(
            db, recipients,
            "Critical knowledge issues detected" if has_critical else "High-severity knowledge issues detected",
            f"Analysis found {n_out} high/critical outdated statement(s) and {n_conf} conflict(s) that need attention.",
            "critical" if has_critical else "warning",
            "/app/outdated" if n_out else "/app/conflicts",
        )

    _refresh_document_flags(db, scope_ids)
    db.flush()
    return len(new_outdated), len(new_conflicts), actions


def _refresh_document_flags(db: Session, scope_ids: set[int] | None) -> None:
    """Mark facts as outdated and set document status from open findings."""
    # Both sides of a pair can change, so we refresh every document (cheap: few columns).
    docs_q = select(Document)
    open_items = db.scalars(select(OutdatedItem).where(OutdatedItem.status == "open")).all()
    outdated_chunks = {o.chunk_id for o in open_items if o.chunk_id}
    superseded_docs = {o.document_id for o in open_items if o.detection_method != "stale_document"}
    for fact in db.scalars(select(KnowledgeFact)):
        fact.is_outdated = fact.chunk_id in outdated_chunks
    for doc in db.scalars(docs_q):
        if doc.status == "archived":
            continue
        doc.status = "outdated" if doc.id in superseded_docs else "active"


def refresh_after_status_change(db: Session) -> None:
    """Called when a user resolves/dismisses a finding."""
    _refresh_document_flags(db, None)
    recompute_all_risks(db)


# ============================================================ public entry points

def _comparable_docs(db: Session) -> list[Document]:
    return list(db.scalars(select(Document).where(Document.status != "archived").order_by(Document.id)))


def analyze_document(db: Session, doc: Document, user: User | None = None, reingest: bool = False) -> AnalysisResult:
    """Analyse one document against every other document."""
    started = time.perf_counter()
    cfg = get_app_settings(db)
    if reingest or not doc.processed:
        ingest_document(db, doc)
    findings = Findings()
    if doc.status != "archived":
        target = build_index(db, doc)
        for other in _comparable_docs(db):
            if other.id == doc.id:
                continue
            if not other.processed:
                ingest_document(db, other)
            pair = compare_pair(target, build_index(db, other), cfg)
            findings.outdated += pair.outdated
            findings.conflicts += pair.conflicts
            findings.dependencies += pair.dependencies
        findings.outdated += single_document_checks(target, cfg, date.today())
    n_out, n_conf, n_act = _persist(db, {doc.id}, findings, cfg, user)
    recompute_all_risks(db)
    log_action(db, user, "analyze", "document", doc.id,
               {"title": doc.title, "outdated": len(findings.outdated), "conflicts": len(findings.conflicts)})
    db.commit()
    return AnalysisResult(
        documents_analyzed=1,
        outdated_found=len({c.fingerprint for c in findings.outdated}),
        conflicts_found=len({c.fingerprint for c in findings.conflicts}),
        dependencies_found=len(findings.dependencies),
        actions_created=n_act,
        duration_ms=int((time.perf_counter() - started) * 1000),
    )


def analyze_all(db: Session, user: User | None = None, reingest: bool = False) -> AnalysisResult:
    """Full analysis: compare every pair of documents once."""
    started = time.perf_counter()
    cfg = get_app_settings(db)
    docs = _comparable_docs(db)
    for doc in docs:
        if reingest or not doc.processed:
            ingest_document(db, doc)
    indexes = [build_index(db, d) for d in docs]
    findings = Findings()
    today = date.today()
    for i, a in enumerate(indexes):
        findings.outdated += single_document_checks(a, cfg, today)
        for b in indexes[i + 1:]:
            pair = compare_pair(a, b, cfg)
            findings.outdated += pair.outdated
            findings.conflicts += pair.conflicts
            findings.dependencies += pair.dependencies
    n_out, n_conf, n_act = _persist(db, None, findings, cfg, user)
    recompute_all_risks(db)
    log_action(db, user, "analyze", "analysis", None,
               {"documents": len(docs), "outdated": len(findings.outdated), "conflicts": len(findings.conflicts)})
    db.commit()
    return AnalysisResult(
        documents_analyzed=len(docs),
        outdated_found=len({c.fingerprint for c in findings.outdated}),
        conflicts_found=len({c.fingerprint for c in findings.conflicts}),
        dependencies_found=len(findings.dependencies),
        actions_created=n_act,
        duration_ms=int((time.perf_counter() - started) * 1000),
    )


def reindex_if_chunker_changed(db: Session) -> bool:
    """If the sentence splitter was improved since documents were indexed (e.g. the
    PDF line-joining fix), rebuild all chunks/embeddings once. Returns True if it ran."""
    from ..models import AppSetting

    row = db.get(AppSetting, "chunker_version")
    if row is not None and row.value == nlp.CHUNKER_VERSION:
        return False
    has_docs = db.scalar(select(Document.id).limit(1)) is not None
    if has_docs:
        analyze_all(db, None, reingest=True)
    if row is None:
        db.add(AppSetting(key="chunker_version", value=nlp.CHUNKER_VERSION))
    else:
        row.value = nlp.CHUNKER_VERSION
    db.commit()
    return has_docs
