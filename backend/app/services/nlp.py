"""Step 2 of the pipeline: natural-language processing helpers.

1. `split_sentences`   - break a document into sentences (our "chunks").
2. `extract_facts`     - find structured facts in a sentence with regular
                         expressions: money, percentages, durations, dates, counts.
3. `keywords`          - the important words of a sentence (stop-words removed).
4. `polarity`          - is the sentence permissive (+1) or negative/prohibitive (-1)?
5. `find_explicit_markers` / `find_expired_dates` - rule-based outdated signals.

These are deliberately transparent rules so every decision can be explained.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime

# ---------------------------------------------------------------- sentences

# Bump this when split_sentences changes, so existing documents are re-indexed on startup.
CHUNKER_VERSION = 2

_ABBREVIATIONS = ["e.g.", "i.e.", "etc.", "Rs.", "No.", "approx.", "Mr.", "Mrs.", "Dr.", "vs.", "Inc.", "Ltd."]
_SENTENCE_BOUNDARY = re.compile(r"(?<=[.!?;])\s+(?=[A-Z0-9\"'(₹$€£])")


@dataclass
class Sentence:
    text: str
    heading: str | None

    @property
    def embedding_text(self) -> str:
        """Text sent to the AI model. The section heading adds context
        (e.g. heading 'Refund Policy' + sentence 'Requests must be made within 30 days')."""
        return f"{self.heading}: {self.text}" if self.heading else self.text


def _is_heading(line: str) -> bool:
    words = line.split()
    return (
        0 < len(words) <= 8
        and not re.search(r"[.!?:;,]$", line)
        and not re.search(r"\d{2,}", line)
        and not line[0].islower()
        # a heading never ends with 'the', 'will', 'of'... - that is a sentence broken across lines
        and words[-1].lower() not in STOPWORDS
    )


_TOC_LINE = re.compile(r"(\.{4,}|…{2,}|\s\.\s\.\s\.)\s*\d*\s*$")
_PAGE_LINE = re.compile(r"^(page\s+\d+(\s+of\s+\d+)?|\d+\s*/\s*\d+|\d{1,3})$", re.IGNORECASE)
_TERMINAL = re.compile(r"[.!?:;]['\")\]]?$")


def is_noise_line(line: str) -> bool:
    """Table-of-contents rows ('Leave Policy ........ 12') and page numbers carry no knowledge."""
    return bool(_TOC_LINE.search(line) or _PAGE_LINE.match(line.strip()))


def _reflow(text: str) -> list[str]:
    """PDFs break sentences at the end of every printed line. Join a line to the
    previous one when the previous line has not finished its sentence, so
    'Employees on leave of absence do not' + 'accrue PTO time.' becomes one sentence."""
    lines: list[str] = []
    for raw_line in text.split("\n"):
        line = raw_line.strip(" \t-•*#")
        if not line or is_noise_line(line):
            if not line and lines and lines[-1] != "":
                lines.append("")  # a blank line ends a paragraph
            continue
        prev = lines[-1] if lines else ""
        continues = (
            prev
            and not _TERMINAL.search(prev)
            and not _is_heading(prev)
            and (line[0].islower() or line[0].isdigit() or line[0] in "(\"'" or len(prev.split()) >= 6)
        )
        if continues:
            lines[-1] = f"{prev} {line}"
        else:
            lines.append(line)
    return [line for line in lines if line]


def split_sentences(text: str) -> list[Sentence]:
    sentences: list[Sentence] = []
    heading: str | None = None
    for line in _reflow(text):
        if _is_heading(line):
            heading = line
            continue
        protected = line
        for i, abbr in enumerate(_ABBREVIATIONS):
            protected = protected.replace(abbr, f"__ABBR{i}__")
        for part in _SENTENCE_BOUNDARY.split(protected):
            for i, abbr in enumerate(_ABBREVIATIONS):
                part = part.replace(f"__ABBR{i}__", abbr)
            part = part.strip()
            if len(part.split()) >= 3:
                sentences.append(Sentence(part, heading))
    return sentences


# ---------------------------------------------------------------- keywords

STOPWORDS = set(
    """a an the and or but if then else of to in on at by for with from as is are was were be been being
    this that these those it its they them their there here we our you your he she his her i me my
    shall should will would can could may might must do does did done has have had having not no
    all any each every some such than so very also into over under within up down out about after before
    per via upon only just more most less least other same new old following above below while which who whom
    whose what when where why how one two three four five six seven eight nine ten
    """.split()
)
_WORD = re.compile(r"[a-zA-Z][a-zA-Z\-]+")


def keywords(sentence: str) -> set[str]:
    words = {w.lower().strip("-") for w in _WORD.findall(sentence)}
    return {_stem(w) for w in words if w not in STOPWORDS and len(w) > 2}


def _stem(word: str) -> str:
    """Very small stemmer so 'refunds'/'refund' and 'approved'/'approval' match."""
    for suffix in ("ations", "ation", "ments", "ment", "ings", "ing", "ies", "ed", "es", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 4:
            return word[: -len(suffix)]
    return word


def jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


# ---------------------------------------------------------------- facts

@dataclass
class Fact:
    fact_type: str  # monetary|percentage|duration|date|count
    value_text: str
    value_numeric: float | None
    unit: str | None
    subject: str


_NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
    "ten": 10, "eleven": 11, "twelve": 12, "fifteen": 15, "twenty": 20, "thirty": 30, "forty": 40,
    "forty-five": 45, "sixty": 60, "ninety": 90, "hundred": 100,
}
_NUM = r"(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?"
_NUM_OR_WORD = rf"(?:{_NUM}|{'|'.join(sorted(_NUMBER_WORDS, key=len, reverse=True))})"
_MULTIPLIERS = {"k": 1e3, "thousand": 1e3, "lakh": 1e5, "lakhs": 1e5, "million": 1e6, "crore": 1e7, "crores": 1e7}

MONEY_RE = re.compile(
    rf"(?P<cur>\$|US\$|USD|INR|Rs\.?|₹|€|EUR|£|GBP)\s?(?P<num>{_NUM})\s?(?P<mult>k|thousand|lakhs?|million|crores?)?\b"
    rf"|(?P<num2>{_NUM})\s?(?P<mult2>thousand|lakhs?|million|crores?)?\s?(?P<cur2>USD|INR|dollars|rupees|euros|EUR)\b",
    re.IGNORECASE,
)
PERCENT_RE = re.compile(rf"(?P<num>{_NUM})\s?(?:%|percent\b)", re.IGNORECASE)
DURATION_RE = re.compile(
    rf"\b(?P<num>{_NUM_OR_WORD})[\s\-]*(?:\((?:{_NUM})\)\s*)?(?P<qual>business|working|calendar)?\s*"
    rf"(?P<unit>hours?|days?|weeks?|months?|years?)\b",
    re.IGNORECASE,
)
_MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec"
DATE_RE = re.compile(
    rf"\b(?P<iso>\d{{4}}-\d{{2}}-\d{{2}})\b"
    rf"|\b(?P<dmy>\d{{1,2}}/\d{{1,2}}/\d{{4}})\b"
    rf"|\b(?P<mdy>(?:{_MONTHS})\.?\s+\d{{1,2}}(?:st|nd|rd|th)?,?\s+\d{{4}})\b"
    rf"|\b(?P<dmy2>\d{{1,2}}(?:st|nd|rd|th)?\s+(?:{_MONTHS})\.?,?\s+\d{{4}})\b"
    rf"|\b(?P<my>(?:{_MONTHS})\.?\s+\d{{4}})\b",
    re.IGNORECASE,
)
COUNT_RE = re.compile(
    rf"\b(?P<num>{_NUM_OR_WORD})\s+(?:\w+\s)?(?P<unit>approvals?|signatures?|attempts?|employees?|managers?|quotes?|"
    rf"quotations?|references?|receipts?|sessions?|levels?|steps?|copies|items?|times|members?|reviewers?|vendors?|"
    rf"characters?|digits?|licen[cs]es?|devices?|users?)\b",
    re.IGNORECASE,
)

_UNIT_TO_DAYS = {"hour": 1 / 24, "day": 1, "week": 7, "month": 30, "year": 365}


def _to_number(token: str) -> float | None:
    token = token.lower().replace(",", "")
    if token in _NUMBER_WORDS:
        return float(_NUMBER_WORDS[token])
    try:
        return float(token)
    except ValueError:
        return None


def parse_date(text: str) -> date | None:
    cleaned = re.sub(r"(\d)(st|nd|rd|th)", r"\1", text.strip()).replace(",", "").replace(".", "")
    cleaned = re.sub(r"\bsept\b", "sep", cleaned, flags=re.IGNORECASE)
    formats = ["%Y-%m-%d", "%d/%m/%Y", "%B %d %Y", "%b %d %Y", "%d %B %Y", "%d %b %Y", "%B %Y", "%b %Y"]
    for fmt in formats:
        try:
            return datetime.strptime(cleaned, fmt).date()
        except ValueError:
            continue
    return None


def subject_of(sentence: str) -> str:
    """A short human-readable label of what the sentence is about."""
    words = [w for w in _WORD.findall(sentence) if w.lower() not in STOPWORDS and len(w) > 2]
    return " ".join(words[:6]).lower()


def extract_facts(sentence: str) -> list[Fact]:
    facts: list[Fact] = []
    subject = subject_of(sentence)
    taken: list[tuple[int, int]] = []

    def free(span: tuple[int, int]) -> bool:
        return all(span[1] <= s or span[0] >= e for s, e in taken)

    for m in MONEY_RE.finditer(sentence):
        num = _to_number(m.group("num") or m.group("num2") or "")
        if num is None:
            continue
        mult = (m.group("mult") or m.group("mult2") or "").lower()
        num *= _MULTIPLIERS.get(mult, 1)
        currency = (m.group("cur") or m.group("cur2") or "").upper().rstrip(".")
        currency = {"$": "USD", "US$": "USD", "DOLLARS": "USD", "RS": "INR", "₹": "INR", "RUPEES": "INR",
                    "€": "EUR", "EUROS": "EUR", "£": "GBP"}.get(currency, currency)
        facts.append(Fact("monetary", m.group(0).strip(), num, currency, subject))
        taken.append(m.span())

    for m in PERCENT_RE.finditer(sentence):
        if free(m.span()):
            facts.append(Fact("percentage", m.group(0).strip(), _to_number(m.group("num")), "%", subject))
            taken.append(m.span())

    for m in DATE_RE.finditer(sentence):
        parsed = parse_date(m.group(0))
        if parsed and free(m.span()):
            facts.append(Fact("date", m.group(0).strip(), float(parsed.toordinal()), "date", subject))
            taken.append(m.span())

    for m in DURATION_RE.finditer(sentence):
        num = _to_number(m.group("num"))
        if num is None or not free(m.span()):
            continue
        unit = m.group("unit").lower().rstrip("s")
        qual = (m.group("qual") or "").lower()
        days = num * _UNIT_TO_DAYS[unit]
        label = f"{qual} {unit}s".strip() if qual else f"{unit}s"
        facts.append(Fact("duration", m.group(0).strip(), round(days, 3), label, subject))
        taken.append(m.span())

    for m in COUNT_RE.finditer(sentence):
        num = _to_number(m.group("num"))
        if num is None or not free(m.span()):
            continue
        facts.append(Fact("count", m.group(0).strip(), num, _stem(m.group("unit").lower()), subject))
        taken.append(m.span())

    return facts


def comparable_values(facts: list[Fact], fact_type: str) -> dict[str, set[float]]:
    """Group fact values of one type by unit, e.g. {'business days': {14.0}}."""
    groups: dict[str, set[float]] = {}
    for f in facts:
        if f.fact_type == fact_type and f.value_numeric is not None:
            key = f.unit or ""
            if fact_type == "duration":
                # 'business days' and 'calendar days' are different units; plain days/weeks/months are comparable
                key = "business" if "business" in key or "working" in key else "calendar"
            groups.setdefault(key, set()).add(f.value_numeric)
    return groups


# ---------------------------------------------------------------- polarity / rules

_NEGATIVE = re.compile(
    r"\b(not|never|no longer|cannot|can't|won't|isn't|aren't|prohibited|forbidden|disallowed|"
    r"ineligible|optional|discontinued|without)\b",
    re.IGNORECASE,
)


def polarity(sentence: str) -> int:
    """+1 for permissive/affirmative statements, -1 for negative ones.
    Two very similar sentences with opposite polarity are a policy contradiction:
    'Employees may work remotely' vs 'Employees may not work remotely'."""
    return -1 if _NEGATIVE.search(sentence) else 1


_EXPLICIT_MARKERS = re.compile(
    r"\b(deprecated|obsolete|superseded|outdated|no longer (?:valid|applicable|in effect|supported)|"
    r"to be (?:revised|updated|replaced)|legacy process|pending revision|will be discontinued)\b",
    re.IGNORECASE,
)
_EXPIRY_CONTEXT = re.compile(
    r"\b(valid until|valid till|valid through|effective until|effective till|expires? on|expiry date|"
    r"ends on|until|till|through|up to)\b",
    re.IGNORECASE,
)


def find_explicit_markers(sentence: str) -> str | None:
    m = _EXPLICIT_MARKERS.search(sentence)
    return m.group(0) if m else None


def find_expired_dates(sentence: str, today: date) -> date | None:
    """Return a past date that the sentence says something is valid 'until'."""
    if not _EXPIRY_CONTEXT.search(sentence):
        return None
    for m in DATE_RE.finditer(sentence):
        prefix = sentence[max(0, m.start() - 40): m.start()]
        if _EXPIRY_CONTEXT.search(prefix):
            parsed = parse_date(m.group(0))
            if parsed and parsed < today:
                return parsed
    return None
