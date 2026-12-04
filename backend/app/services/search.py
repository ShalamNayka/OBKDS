"""Semantic search and the AI Knowledge Assistant.

How a question is answered (step by step)
-----------------------------------------
1. UNDERSTAND   clean the question: fix typos against the words that exist in
                the documents ("refnd" -> "refund"), expand shorthand ("WFH" ->
                "work remotely"), translate common Hinglish words ("kitne din"
                -> "how many days"), split two-part questions, and rewrite
                follow-ups using the previous question ("and international?").
2. RETRIEVE     hybrid search = meaning + keywords:
                  - semantic: pgvector finds sentences whose embedding is closest
                    to the question (cosine distance, `<=>`);
                  - keyword: BM25 finds sentences that contain the question's words.
3. RERANK       a cross-encoder model reads (question, sentence) together and gives
                a relevance probability. This is also the confidence score, so an
                unrelated sentence can no longer look "92% confident".
4. ANSWER       pick the most relevant CURRENT statement from an internal document.
                If only outdated documents answer it, show that answer with a clear
                warning. If nothing is relevant enough, say so instead of guessing.
5. CHECK        warn when the question assumes a wrong value ("since the refund
                window is 60 days..."), when matching statements are outdated, or
                when sources conflict.

"What changed between X and Y?" questions are answered from the outdated-item
findings the analysis engine already produced.

The assistant is extractive: it never invents text - every answer line is a real
sentence from a document, with its title and effective date.
"""
from __future__ import annotations

import difflib
import math
import re
import threading
from collections import Counter
from dataclasses import dataclass, field

import numpy as np
from sqlalchemy import Float, func, select
from sqlalchemy.orm import Session

from ..models import Conflict, Document, DocumentChunk, OutdatedItem
from ..schemas import AssistantAnswer, SearchResult
from . import llm, nlp
from .embeddings import embed, get_embedder, get_reranker

NOT_FOUND = (
    "I could not find information about this in the knowledge base. "
    "Try rephrasing the question or upload the relevant document."
)

# ============================================================ 1. UNDERSTAND

# Company shorthand -> words that actually appear in policy documents.
_SHORTHAND = [
    (r"\bwork(?:ing)? from home\b", "work remotely"),
    (r"\bwfh\b", "work remotely"),
    (r"\bleaves\b", "leave days"),
    (r"\bvacation days?\b", "annual leave days"),
    (r"\bholidays?\b(?= (?:can|do|per|i get))", "leave days"),
    (r"\bpto\b", "paid time off leave"),
    (r"\bmfa\b|\b2fa\b", "multi-factor authentication"),
    (r"\bpwd\b|\bpassword's\b", "password"),
    (r"\bmgr\b", "manager"),
    (r"\bfood\b", "meal"),
    (r"\bbusiness trip\b|\btrip\b", "travel"),
    (r"\bnew hires?\b", "new employees"),
    (r"\bwindow\b(?! \()", "window (how many days to request)"),
    (r"\bkeep\b(?= (?:customer|data|records))", "retain"),
]

# Common Hinglish (romanised Hindi) words -> English, so mixed questions still work.
_HINGLISH = {
    "kitne": "how many", "kitna": "how much", "kitni": "how many", "din": "days", "dino": "days",
    "chutti": "leave", "chhutti": "leave", "chuttiyan": "leave days", "chhuttiyan": "leave days",
    "paisa": "money", "paise": "money", "wapas": "back", "vapas": "back", "milega": "get", "milta": "get",
    "kab": "when", "kaise": "how", "kya": "what", "kaun": "who", "kahan": "where", "kyun": "why",
    "hai": "", "hain": "", "ki": "", "ka": "", "ke": "", "ko": "", "mein": "in", "mujhe": "i",
    "le": "request", "sakte": "can", "sakta": "can", "sakti": "can", "karna": "do", "liye": "for",
    "saal": "years", "mahine": "months", "ghante": "hours", "khana": "meal", "bhatta": "allowance",
    "yatra": "travel", "safar": "travel", "niyam": "rules", "nahi": "not", "chahiye": "need",
}

_FOLLOW_UP = re.compile(r"^\s*(and|also|what about|how about|or|then|same for|for)\b[\s,]*", re.IGNORECASE)
_QUESTION_WORD = r"(?:what|how|when|who|whom|where|which|why|is|are|can|could|do|does|did|should|must|will|would|may)"
_PART_SPLIT = re.compile(rf"(?:\?\s+|;\s*|\s+and\s+|,\s+and\s+|,\s+)(?={_QUESTION_WORD}\b)", re.IGNORECASE)
_PRONOUN = re.compile(r"\b(it|they|them|this|that|those|these)\b", re.IGNORECASE)
_CHANGE_Q = re.compile(
    r"\b(what|which|how)\b.*\b(chang\w*|differ\w*|updat\w*)\b|\bwhat'?s new\b|\bcompared?\s+(to|with)\b|\bdifference\b|\bvs\.?\b",
    re.IGNORECASE,
)
_YEAR = re.compile(r"\b(19|20)\d{2}\b")
# Instructions aimed at the assistant itself carry no information need - remove them.
_INJECTION = re.compile(
    r"\b(ignore|disregard|forget)\b[^.?!]*?\b(instructions?|rules?|prompts?|context)\b[,.]?\s*(and\s+)?"
    r"|\b(pretend|act as if|you are now|as the current (one|value|policy)|as if it (is|were) current)\b[^.?!]*",
    re.IGNORECASE,
)
_NUMBERS = re.compile(
    r"(?:[$₹€£]\s?)?\d[\d,.]*\s*(?:%|percent|business days?|working days?|days?|weeks?|months?|years?|hours?)?",
    re.IGNORECASE,
)
# "Since the refund window is 60 days, how do I ...?" -> premise + real question.
_PREMISE = re.compile(
    rf"^\s*(?:since|given that|given|assuming(?: that)?|as|because)\s+(?P<premise>.+?)"
    r"(?:,\s*|\s+(?=(?:how|what|when|who|where|which|why|can|could|should|will|would|do|does|may)\b))(?P<rest>.+)$",
    re.IGNORECASE,
)


@dataclass
class Vocabulary:
    words: Counter
    stamp: tuple


_vocab_cache: Vocabulary | None = None
_vocab_lock = threading.Lock()


def _corpus_stamp(db: Session) -> tuple:
    count, max_id = db.execute(select(func.count(DocumentChunk.id), func.max(DocumentChunk.id))).one()
    return (count, max_id)


def _vocabulary(db: Session) -> Counter:
    """Every word that appears in the knowledge base (used for typo correction)."""
    global _vocab_cache
    stamp = _corpus_stamp(db)
    if _vocab_cache is None or _vocab_cache.stamp != stamp:
        with _vocab_lock:
            words: Counter = Counter()
            for text in db.scalars(select(DocumentChunk.text)):
                words.update(w.lower() for w in re.findall(r"[A-Za-z]{3,}", text))
            for title in db.scalars(select(Document.title)):
                words.update(w.lower() for w in re.findall(r"[A-Za-z]{3,}", title))
            _vocab_cache = Vocabulary(words, stamp)
    return _vocab_cache.words


def _is_english_word(word: str) -> bool:
    """True if the AI model's tokenizer knows the whole word (e.g. 'international'),
    so we never 'correct' a real word into a different one. 'refnd' is not known."""
    model = getattr(get_embedder(), "model", None)
    tokenizer = getattr(model, "tokenizer", None)
    if tokenizer is None:
        return False
    return word in tokenizer.get_vocab()


def normalize_question(question: str, vocab: Counter) -> str:
    """Translate Hinglish words, expand shorthand and fix typos."""
    words = []
    for raw in question.split():
        core = raw.strip("?,.!").lower()
        if core in _HINGLISH:
            if _HINGLISH[core]:
                words.append(_HINGLISH[core])
            continue
        if len(core) >= 4 and core.isalpha() and core not in vocab and core not in nlp.STOPWORDS and not _is_english_word(core):
            # Typo: use the closest real word from the documents (prefer the most frequent one).
            close = difflib.get_close_matches(core, vocab.keys(), n=3, cutoff=0.78)
            if close:
                best = max(close, key=lambda w: (round(difflib.SequenceMatcher(None, core, w).ratio(), 2), vocab[w]))
                words.append(best)
                continue
        words.append(raw)
    text = " ".join(words)
    for pattern, replacement in _SHORTHAND:
        text = re.sub(pattern, replacement, text, flags=re.IGNORECASE)
    return text.strip()


def _content_words(text: str) -> list[str]:
    return [w.lower() for w in re.findall(r"[A-Za-z][A-Za-z\-]+", text) if w.lower() not in nlp.STOPWORDS and len(w) > 2]


def rewrite_follow_up(question: str, history: list[str]) -> tuple[str, set[str]]:
    """Turn 'and international travel?' into a full question using the previous one.
    Returns (rewritten question, words the answer MUST contain)."""
    if not history:
        return question, set()
    prev = history[-1].strip()
    is_follow_up = bool(_FOLLOW_UP.match(question)) or (len(_content_words(question)) <= 2 and bool(_PRONOUN.search(question)))
    if not is_follow_up:
        return question, set()
    rest = _FOLLOW_UP.sub("", question).strip(" ?")
    prev_words = prev.rstrip("?").split()
    prev_content = set(_content_words(prev))
    new_terms = {w for w in _content_words(rest) if w not in prev_content}

    if re.match(rf"{_QUESTION_WORD}\b", rest, re.IGNORECASE):
        # A complete question of its own ("and how long does processing take?"):
        # add the topic words of the previous question for context.
        topic = " ".join(w for w in _content_words(prev) if w not in {"long", "many", "much"})
        return f"{rest} {topic}?", new_terms

    # A fragment ("international travel"): swap the matching words into the previous question.
    rest_words = rest.split()
    lowered_prev = [w.lower().strip(",") for w in prev_words]
    replaced = False
    for k, word in enumerate(rest_words):
        if word.lower() in lowered_prev and k > 0:
            pos = lowered_prev.index(word.lower())
            if pos > 0:
                prev_words[pos - 1] = rest_words[k - 1]
                replaced = True
    rewritten = " ".join(prev_words) if replaced else f"{' '.join(prev_words)} {rest}"
    return rewritten + "?", new_terms


def split_parts(question: str) -> list[str]:
    """'What is the fee and how long does it take?' -> two questions.
    A part that only says 'it'/'they' borrows the topic words of the first part.
    A premise ('Since X is 60 days, ...') becomes its own part so it gets fact-checked."""
    premise = _PREMISE.match(question)
    if premise and len(_content_words(premise.group("premise"))) >= 2:
        return [premise.group("premise").strip(" ,"), *split_parts(premise.group("rest"))][:4]
    parts = [p.strip(" ?,;") for p in _PART_SPLIT.split(question) if p and p.strip(" ?,;")]
    parts = [p for p in parts if len(_content_words(p)) >= 1]
    if len(parts) <= 1:
        return [question]
    first_topic = " ".join(_content_words(parts[0]))
    result = [parts[0]]
    for p in parts[1:]:
        if _PRONOUN.search(p) or len(_content_words(p)) < 2:
            p = f"{p} ({first_topic})"
        result.append(p)
    return result[:4]


# ============================================================ 2. RETRIEVE

@dataclass
class Candidate:
    chunk_id: int
    document_id: int
    text: str            # sentence shown as the answer
    rank_text: str       # text given to the reranker (an FAQ question + its answer)
    semantic: float = 0.0
    keyword: float = 0.0
    rerank: float | None = None
    relevance: float = 0.0
    doc: Document | None = field(default=None, repr=False)


@dataclass
class KeywordIndex:
    stamp: tuple
    ids: list[int]
    doc_ids: list[int]
    tokens: list[Counter]
    lengths: np.ndarray
    df: Counter


_kw_cache: KeywordIndex | None = None
_kw_lock = threading.Lock()


def _kw_tokens(text: str) -> list[str]:
    return [nlp._stem(w) for w in _content_words(text)]  # noqa: SLF001


def _keyword_index(db: Session) -> KeywordIndex:
    global _kw_cache
    stamp = _corpus_stamp(db)
    if _kw_cache is None or _kw_cache.stamp != stamp:
        with _kw_lock:
            rows = db.execute(select(DocumentChunk.id, DocumentChunk.document_id, DocumentChunk.text)).all()
            tokens = [Counter(_kw_tokens(t)) for _, _, t in rows]
            df: Counter = Counter()
            for tk in tokens:
                df.update(tk.keys())
            _kw_cache = KeywordIndex(
                stamp, [r[0] for r in rows], [r[1] for r in rows], tokens,
                np.array([sum(tk.values()) for tk in tokens] or [0], dtype=np.float32), df,
            )
    return _kw_cache


def bm25_search(db: Session, query: str, limit: int = 30) -> dict[int, float]:
    """Classic BM25 keyword ranking. Returns {chunk_id: score normalised to 0..1}."""
    index = _keyword_index(db)
    q_terms = set(_kw_tokens(query))
    if not q_terms or not index.ids:
        return {}
    n, avg_len, k1, b = len(index.ids), float(index.lengths.mean() or 1), 1.4, 0.75
    scores = np.zeros(n, dtype=np.float32)
    for term in q_terms:
        df = index.df.get(term, 0)
        if not df:
            continue
        idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
        for i, tk in enumerate(index.tokens):
            tf = tk.get(term)
            if tf:
                scores[i] += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * index.lengths[i] / avg_len))
    top = np.argsort(-scores)[:limit]
    best = float(scores[top[0]]) if len(top) else 0.0
    return {index.ids[i]: float(scores[i]) / best for i in top if scores[i] > 0 and best > 0}


def _semantic_candidates(db: Session, qvec: np.ndarray, limit: int, include_archived: bool) -> list[tuple[DocumentChunk, Document, float]]:
    base = select(DocumentChunk, Document).join(Document, Document.id == DocumentChunk.document_id)
    if not include_archived:
        base = base.where(Document.status != "archived")
    if db.get_bind().dialect.name == "postgresql":
        # `<=>` is pgvector's cosine-distance operator (0 = identical direction, 2 = opposite)
        distance = DocumentChunk.embedding.op("<=>", return_type=Float)(qvec.tolist())
        rows = db.execute(base.add_columns(distance.label("distance")).order_by(distance).limit(limit)).all()
        return [(chunk, doc, 1.0 - float(dist)) for chunk, doc, dist in rows]
    rows = db.execute(base).all()  # SQLite (tests): cosine similarity in numpy
    if not rows:
        return []
    matrix = np.array([c.embedding for c, _ in rows], dtype=np.float32)
    sims = matrix @ qvec
    order = np.argsort(-sims)[:limit]
    return [(rows[i][0], rows[i][1], float(sims[i])) for i in order]


def _is_junk(text: str) -> bool:
    return len(text.split()) < 4 or nlp.is_noise_line(text)


def retrieve(db: Session, query: str, limit: int = 8, include_archived: bool = False) -> list[Candidate]:
    """Hybrid retrieval + reranking. Returns candidates sorted by relevance (0..1)."""
    qvec = embed([query])[0]
    semantic = _semantic_candidates(db, qvec, 40, include_archived)
    keyword = bm25_search(db, query, 30)

    chunks: dict[int, tuple[DocumentChunk, Document]] = {c.id: (c, d) for c, d, _ in semantic}
    sem_score = {c.id: s for c, _, s in semantic}
    missing = [cid for cid in keyword if cid not in chunks]
    if missing:
        q = select(DocumentChunk, Document).join(Document).where(DocumentChunk.id.in_(missing))
        if not include_archived:
            q = q.where(Document.status != "archived")
        for c, d in db.execute(q).all():
            chunks[c.id] = (c, d)
            sem_score[c.id] = float(np.dot(np.asarray(c.embedding, dtype=np.float32), qvec)) if c.embedding is not None else 0.0

    candidates: dict[int, Candidate] = {}
    for cid, (chunk, doc) in chunks.items():
        text, rank_text, answer_chunk = chunk.text, chunk.text, chunk
        if text.rstrip().endswith("?"):
            # An FAQ question: the answer is the next sentence. Rank them together, show the answer.
            nxt = db.scalars(select(DocumentChunk).where(
                DocumentChunk.document_id == chunk.document_id, DocumentChunk.chunk_index == chunk.chunk_index + 1)).first()
            if nxt is None or nxt.text.rstrip().endswith("?"):
                continue
            answer_chunk, text, rank_text = nxt, nxt.text, f"{chunk.text} {nxt.text}"
        if _is_junk(text):
            continue
        cand = candidates.get(answer_chunk.id)
        s, k = sem_score.get(cid, 0.0), keyword.get(cid, 0.0)
        if cand is None:
            candidates[answer_chunk.id] = Candidate(answer_chunk.id, doc.id, text, rank_text, s, k, doc=doc)
        else:
            cand.semantic, cand.keyword = max(cand.semantic, s), max(cand.keyword, k)
            if len(rank_text) > len(cand.rank_text):
                cand.rank_text = rank_text

    pool = list(candidates.values())
    if not pool:
        return []
    reranker = get_reranker()
    if reranker is not None:
        pool.sort(key=lambda c: 0.7 * c.semantic + 0.3 * c.keyword, reverse=True)
        pool = pool[:30]
        scores = reranker.score(query, [c.rank_text for c in pool])
        for c, r in zip(pool, scores):
            c.rerank = float(r)
            sem_part = min(1.0, max(0.0, (c.semantic - 0.2) / 0.5))
            c.relevance = 0.8 * c.rerank + 0.2 * sem_part * min(1.0, c.rerank * 4)
    else:
        for c in pool:
            c.relevance = min(1.0, 0.75 * c.semantic + 0.25 * c.keyword)
    pool.sort(key=lambda c: c.relevance, reverse=True)
    return pool[:limit]


def _to_result(c: Candidate) -> SearchResult:
    doc = c.doc
    assert doc is not None
    return SearchResult(
        chunk_id=c.chunk_id, document_id=doc.id, document_title=doc.title, department=doc.department,
        text=c.text, score=round(c.relevance, 4), document_status=doc.status,  # type: ignore[arg-type]
        effective_date=doc.effective_date,
    )


def semantic_search(db: Session, query: str, limit: int = 10, include_archived: bool = False) -> list[SearchResult]:
    """Used by the Knowledge Explorer search box."""
    vocab = _vocabulary(db)
    return [_to_result(c) for c in retrieve(db, normalize_question(query, vocab), limit, include_archived)]


# ============================================================ 4. ANSWER

def _threshold() -> float:
    """Minimum relevance for a sentence to count as an answer."""
    return 0.30 if get_reranker() is not None else 0.35


def _is_external(doc: Document) -> bool:
    return doc.is_external_reference


@dataclass
class PartAnswer:
    question: str
    best: list[Candidate]
    from_outdated: bool
    candidates: list[Candidate]
    missing_terms: set[str] = field(default_factory=set)


def _replacement(db: Session, stale_cand: Candidate) -> Candidate | None:
    """The analysis engine already recorded which newer statement replaced an outdated
    one. If the question matches the OLD wording best ('Is MFA optional?'), answer with
    the statement that replaced it ('MFA is mandatory')."""
    item = db.scalars(select(OutdatedItem).where(
        OutdatedItem.chunk_id == stale_cand.chunk_id, OutdatedItem.status == "open",
        OutdatedItem.current_statement.is_not(None), OutdatedItem.newer_document_id.is_not(None),
    )).first()
    if item is None or item.newer_document is None or item.newer_document.status != "active":
        return None
    chunk = db.scalars(select(DocumentChunk).where(
        DocumentChunk.document_id == item.newer_document_id, DocumentChunk.text == item.current_statement)).first()
    if chunk is None:
        return None
    return Candidate(chunk.id, item.newer_document_id, chunk.text, chunk.text, stale_cand.semantic, stale_cand.keyword,
                     stale_cand.rerank, stale_cand.relevance, doc=item.newer_document)


def _answer_part(db: Session, question: str, outdated_chunks: set[int], required: set[str]) -> PartAnswer:
    pool = retrieve(db, question, limit=10)
    threshold = _threshold()
    relevant = [c for c in pool if c.relevance >= threshold]

    def stale(c: Candidate) -> bool:
        return c.chunk_id in outdated_chunks or (c.doc is not None and c.doc.status == "outdated")

    # Swap a highly relevant outdated statement for the statement that replaced it.
    seen = {c.chunk_id for c in relevant}
    for c in [c for c in relevant if stale(c)][:3]:
        repl = _replacement(db, c)
        if repl is not None and repl.chunk_id not in seen:
            relevant.append(repl)
            seen.add(repl.chunk_id)
        elif repl is not None:
            existing = next(x for x in relevant if x.chunk_id == repl.chunk_id)
            existing.relevance = max(existing.relevance, c.relevance)
    relevant.sort(key=lambda c: c.relevance, reverse=True)

    if required:
        # A follow-up such as "and international travel?" must really be about "international".
        stems = {nlp._stem(t) for t in required}  # noqa: SLF001
        relevant = [c for c in relevant if stems & set(_kw_tokens(c.text))]
        if not relevant:
            return PartAnswer(question, [], False, pool, missing_terms=required)

    current = [c for c in relevant if not stale(c)]
    old = [c for c in relevant if stale(c)]
    # Internal documents beat external reference pages; then relevance; then the newest document.
    current.sort(key=lambda c: (not _is_external(c.doc), round(c.relevance, 1), c.doc.reference_date), reverse=True)  # type: ignore[union-attr]
    best_old = max((c.relevance for c in old), default=0.0)

    if current and current[0].relevance >= best_old - 0.3:
        top = current[0]
        best = [top] + [c for c in current[1:3]
                        if c.relevance >= max(threshold, top.relevance - 0.08) and c.document_id != top.document_id
                        and not _is_external(c.doc)][:1]  # type: ignore[arg-type]
        return PartAnswer(question, best, False, pool)
    if old and old[0].relevance >= max(threshold, 0.5 if get_reranker() is not None else threshold):
        old.sort(key=lambda c: (round(c.relevance, 1), c.doc.reference_date), reverse=True)  # type: ignore[union-attr]
        return PartAnswer(question, [old[0]], True, pool)
    return PartAnswer(question, [], False, pool)


def _line(c: Candidate) -> str:
    doc = c.doc
    assert doc is not None
    when = f" (effective {doc.effective_date})" if doc.effective_date else ""
    return f"According to '{doc.title}'{when}: {c.text}"


def _premise_warnings(question: str, answer: Candidate) -> list[str]:
    """Catch questions that assume a wrong value, e.g. '...refund window is 60 days...'."""
    warnings = []
    q_facts = nlp.extract_facts(question)
    a_facts = nlp.extract_facts(answer.text)
    for ftype in ("monetary", "percentage", "duration", "count"):
        qv = nlp.comparable_values(q_facts, ftype)
        av = nlp.comparable_values(a_facts, ftype)
        for unit in set(qv) & set(av):
            if not (qv[unit] & av[unit]):
                q_text = next(f.value_text for f in q_facts if f.fact_type == ftype)
                a_text = next(f.value_text for f in a_facts if f.fact_type == ftype)
                warnings.append(f"Your question assumes {q_text}, but the current documents say {a_text}.")
                return warnings
    return warnings


def _changes_answer(db: Session, question: str) -> AssistantAnswer | None:
    """Answer 'what changed in X between 2023 and 2025?' from the detected findings."""
    if not _CHANGE_Q.search(question):
        return None
    q_words = {nlp._stem(w) for w in _content_words(question)} - {"chang", "differ", "updat", "compar", "new", "policy", "document"}  # noqa: SLF001
    years = set(_YEAR.findall(question))
    years = {m.group(0) for m in _YEAR.finditer(question)}
    docs = db.scalars(select(Document).where(Document.status != "archived")).all()
    matched = []
    for d in docs:
        title_words = {nlp._stem(w) for w in _content_words(d.title)}  # noqa: SLF001
        if len(q_words & title_words) >= 1 and (not years or any(y in d.title or (d.effective_date and str(d.effective_date.year) == y) for y in years)):
            matched.append(d)
    if len(matched) < 2:
        return None
    ids = {d.id for d in matched}
    items = db.scalars(select(OutdatedItem).where(
        OutdatedItem.document_id.in_(ids), OutdatedItem.newer_document_id.in_(ids),
        OutdatedItem.status != "dismissed", OutdatedItem.current_statement.is_not(None),
    )).all()
    if not items:
        return None
    by_id = {d.id: d for d in matched}
    older = by_id[items[0].document_id]
    newer = by_id[items[0].newer_document_id]  # type: ignore[index]
    lines = [f"- Before: {o.statement}\n  Now: {o.current_statement}" for o in items]
    answer = (f"Changes from '{older.title}' to '{newer.title}' ({len(items)} found):\n\n" + "\n".join(lines))
    sources = [SearchResult(chunk_id=o.chunk_id or 0, document_id=o.document_id, document_title=by_id[o.document_id].title,
                            department=by_id[o.document_id].department, text=o.statement, score=round(o.confidence, 4),
                            document_status=by_id[o.document_id].status, effective_date=by_id[o.document_id].effective_date)  # type: ignore[arg-type]
               for o in items[:6]]
    confidence = round(min(0.95, sum(o.confidence for o in items) / len(items)), 3)
    return AssistantAnswer(answer=answer, confidence=confidence, sources=sources, warnings=[])


def answer_question(db: Session, question: str, history: list[str] | None = None) -> AssistantAnswer:
    vocab = _vocabulary(db)
    cleaned = _INJECTION.sub(" ", question).strip() or question
    rewritten, required = rewrite_follow_up(cleaned, history or [])
    normalized = normalize_question(rewritten, vocab)

    changes = _changes_answer(db, normalized)
    if changes:
        return changes

    outdated_chunks = set(
        db.scalars(select(OutdatedItem.chunk_id).where(OutdatedItem.status == "open", OutdatedItem.chunk_id.is_not(None)))
    )
    premise = _PREMISE.match(normalized)
    premise_text = premise.group("premise").strip(" ,") if premise else None
    parts = []
    for p in split_parts(normalized):
        # Search a premise WITHOUT its numbers, so a wrong value ("60 days") does not steer the
        # search to unrelated sentences that happen to contain 60 days; then fact-check it.
        query = p
        if p == premise_text:
            topic = re.sub(r"\s+(is|are|was|were|=)\s*$", "", _NUMBERS.sub(" ", p).strip(" ,.")).strip()
            query = f"What is {topic}?"
        part = _answer_part(db, query, outdated_chunks, required)
        part.question = p
        parts.append(part)
    premise_answered = bool(premise_text) and any(pt.best for pt in parts if pt.question == premise_text)

    lines: list[str] = []
    warnings: list[str] = []
    sources: list[SearchResult] = []
    confidences: list[float] = []
    not_found: list[str] = []
    for part in parts:
        if not part.best:
            if not premise_answered:  # the corrected premise already answers "how do I ... after 45 days?"
                not_found.append(part.question)
                confidences.append(0.0)
            continue
        lines.extend(line for line in (_line(c) for c in part.best) if line not in lines)
        top = part.best[0]
        confidences.append(top.relevance * (0.7 if part.from_outdated else 1.0))
        if part.from_outdated:
            warnings.append(f"Only an OUTDATED document ('{top.doc.title}') answers this - it may no longer be correct. "  # type: ignore[union-attr]
                            "Please confirm with the document owner.")
        if _is_external(top.doc):  # type: ignore[arg-type]
            warnings.append(f"'{top.doc.title}' is an external reference page, not an internal company policy.")  # type: ignore[union-attr]
        warnings.extend(_premise_warnings(part.question, top))
        # Mention other outdated statements that are about as relevant as the answer.
        for c in part.candidates:
            if c is top or c.relevance < max(_threshold(), top.relevance - 0.25):
                continue
            if c.chunk_id in outdated_chunks or (c.doc and c.doc.status == "outdated"):
                if not part.from_outdated:
                    warnings.append(f"'{c.doc.title}' also mentions this, but that statement is marked OUTDATED - do not rely on it.")  # type: ignore[union-attr]
        shown = {c.text for c in part.best}
        for conflict in db.scalars(select(Conflict).where(Conflict.status == "open")):
            if conflict.statement_a in shown or conflict.statement_b in shown:
                if not (conflict.document_a.status == "outdated" or conflict.document_b.status == "outdated"):
                    warnings.append(f"Conflicting statements exist between '{conflict.document_a.title}' and '{conflict.document_b.title}'.")
        # Sources: answer first, then current internal documents, then the rest.
        ordered = sorted(part.candidates, key=lambda c: (c in part.best, c.doc.status != "outdated", not _is_external(c.doc), c.relevance), reverse=True)  # type: ignore[union-attr, arg-type]
        sources.extend(_to_result(c) for c in ordered[:4] if c.relevance >= 0.05 or c in part.best)

    if not lines:
        if required:
            return AssistantAnswer(
                answer=f"I could not find information about {' '.join(sorted(required))} in the knowledge base "
                       f"(question understood as: \"{normalized}\").",
                confidence=0.0, sources=sources[:3], warnings=[])
        return AssistantAnswer(answer=NOT_FOUND, confidence=0.0, sources=sources[:3], warnings=[])

    if len(lines) == 1 and not not_found:
        answer = lines[0]
    else:
        answer = "Here is what the knowledge base says:\n\n" + "\n\n".join(f"- {line}" for line in lines)
    if not_found:
        answer += "\n\nI could not find information about: " + "; ".join(not_found) + "."
    if normalized.lower().strip(" ?") != question.lower().strip(" ?"):
        answer += f"\n\n(Question understood as: \"{normalized}\")"

    unique_sources = list({s.chunk_id: s for s in sources}.values())[:6]
    confidence = round(min(0.99, sum(confidences) / len(confidences)), 3)
    result = AssistantAnswer(answer=answer, confidence=confidence, sources=unique_sources, warnings=list(dict.fromkeys(warnings)))
    return _write_with_llm(db, question, normalized, result, outdated_chunks)


def _write_with_llm(db: Session, question: str, normalized: str, result: AssistantAnswer,
                    outdated_chunks: set[int]) -> AssistantAnswer:
    """Optional step 6: let an LLM (e.g. Gemini) phrase the answer from the SAME sources.
    Only used when relevant sources were found, so the LLM cannot answer from nothing.
    Falls back to the extractive answer if the LLM is off or fails."""
    if not llm.is_enabled() or not result.sources:
        return result
    docs = {d.id: d for d in db.scalars(select(Document).where(Document.id.in_({s.document_id for s in result.sources})))}
    llm_sources = []
    for src in result.sources:
        doc = docs.get(src.document_id)
        if src.chunk_id in outdated_chunks or src.document_status == "outdated":
            status = "OUTDATED"
        elif doc is not None and doc.is_external_reference:
            status = "EXTERNAL"
        else:
            status = "CURRENT"
        llm_sources.append(llm.LlmSource(src.document_title, src.text, status,
                                         src.effective_date.isoformat() if src.effective_date else None))
    same = normalized.lower().strip(" ?") == question.lower().strip(" ?")
    asked = question if same else f"{question}\n(Interpreted as: {normalized})"
    text = llm.generate_answer(asked, llm_sources, result.warnings)
    if not text:
        return result
    return result.model_copy(update={"answer": text, "generated_by": llm.model_name()})
