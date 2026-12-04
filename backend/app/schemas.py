"""Pydantic schemas: the shape of data going in and out of the API.

FastAPI uses them to validate request bodies automatically (wrong types or
missing fields return a 422 error) and to document the API at /docs.
"""
import re
from datetime import date, datetime
from typing import Annotated, Any, Generic, Literal, TypeVar

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, field_validator

T = TypeVar("T")

Role = Literal["admin", "manager", "analyst", "viewer"]
Severity = Literal["low", "medium", "high", "critical"]
FindingStatus = Literal["open", "resolved", "dismissed"]
DocStatus = Literal["active", "outdated", "archived"]
ActionStatus = Literal["pending", "in_progress", "completed"]


# ---------------------------------------------------------------- form field rules
# Same rules as the frontend (frontend/src/lib/validation.ts). The browser checks
# give instant feedback; these checks protect the database if the API is called directly.
CompanySize = Literal["1-50", "51-200", "201-1000", "1001-5000", "5000+"]

WORDS_ERROR = "Enter at least 4 letters. Use only letters and single spaces."
EMAIL_ERROR = "Enter a valid email address ending in .com."
_EMAIL_RE = re.compile(
    r"^[A-Za-z0-9_%+-]+(?:\.[A-Za-z0-9_%+-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+com$",
    re.IGNORECASE,
)


def _words(max_len: int):
    """Letters only, words separated by exactly one space, no leading/trailing spaces, >= 4 letters."""
    def check(value: str) -> str:
        words = value.split(" ")  # "  " or a leading/trailing space produces an empty word
        if not all(w.isalpha() for w in words) or sum(len(w) for w in words) < 4:
            raise ValueError(WORDS_ERROR)
        if len(value) > max_len:
            raise ValueError(f"Use at most {max_len} characters.")
        return value
    return check


def _com_email(value: str) -> str:
    if not _EMAIL_RE.fullmatch(value):
        raise ValueError(EMAIL_ERROR)
    return value.lower()


def _strong_password(value: str) -> str:
    """At least 8 characters with an uppercase letter, a number and a special character.
    The error lists what is missing - never the password itself."""
    if len(value) > 128:
        raise ValueError("Password must be at most 128 characters.")
    missing = []
    if len(value) < 8:
        missing.append("at least 8 characters")
    if not any(c.isupper() for c in value):
        missing.append("one uppercase letter")
    if not any(c.isdigit() for c in value):
        missing.append("one number")
    if not any(not c.isalnum() and not c.isspace() for c in value):
        missing.append("one special character")
    if missing:
        listed = missing[0] if len(missing) == 1 else ", ".join(missing[:-1]) + " and " + missing[-1]
        raise ValueError(f"Password must contain {listed}.")
    return value


PersonName = Annotated[str, AfterValidator(_words(60))]
CompanyName = Annotated[str, AfterValidator(_words(100))]
# Job domain dropdown on the Request a Demo form (stored in the job_role column).
JobDomain = Literal[
    "Human Resources (HR)", "Management", "Administration", "Data & Analytics", "IT & Engineering",
    "Finance & Accounting", "Operations", "Sales", "Marketing", "Legal & Compliance",
    "Customer Support", "Quality Assurance", "Other",
]
ComEmail = Annotated[str, AfterValidator(_com_email)]
StrongPassword = Annotated[str, AfterValidator(_strong_password)]

# ---------------------------------------------------------------- document rules
# Same rules as the frontend (validateDocTitle / validateRequiredDate in frontend/src/lib/validation.ts).
TITLE_ERROR = "Title must contain at least 2 characters."
DATE_REQUIRED = "Effective date is required."


def check_doc_title(value: str) -> str:
    """Trim, then require 2-300 characters (rejects empty / whitespace-only / 1-character titles)."""
    value = value.strip()
    if len(value) < 2:
        raise ValueError(TITLE_ERROR)
    if len(value) > 300:
        raise ValueError("Use at most 300 characters.")
    return value


def require_date(value: date | None) -> date:
    """OBKDS decides which document is newer from this date, so it is mandatory."""
    if value is None:
        raise ValueError(DATE_REQUIRED)
    return value


DocTitle = Annotated[str, AfterValidator(check_doc_title)]
RequiredDate = Annotated[date | None, AfterValidator(require_date), Field(default=None, validate_default=True)]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Paginated(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class Message(BaseModel):
    message: str


# ---------------- Users / auth ----------------
class UserRef(ORMModel):
    id: int
    full_name: str


class UserOut(ORMModel):
    id: int
    email: str
    full_name: str
    role: Role
    department: str | None
    is_active: bool
    created_at: datetime
    last_login: datetime | None


class RegisterIn(BaseModel):
    full_name: PersonName
    email: ComEmail
    password: StrongPassword
    department: str | None = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str
    remember_me: bool = False  # "Keep me signed in on this device"


class TokenOut(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    department: str | None = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class UserCreate(RegisterIn):
    role: Role = "analyst"


class UserUpdate(BaseModel):
    full_name: str | None = None
    role: Role | None = None
    department: str | None = None
    is_active: bool | None = None


# ---------------- Documents ----------------
class DocumentOut(BaseModel):
    id: int
    title: str
    filename: str | None
    file_type: str
    department: str
    category: str
    version: str
    effective_date: date | None
    status: DocStatus
    source: str
    word_count: int
    chunk_count: int
    risk_score: float
    risk_level: Severity
    processed: bool
    outdated_count: int
    conflict_count: int
    owner: UserRef | None
    created_at: datetime
    updated_at: datetime


class TextDocumentIn(BaseModel):
    title: DocTitle
    content: str = Field(min_length=10)
    department: str = Field(min_length=1, max_length=100)
    category: str = Field(min_length=1, max_length=100)
    version: str | None = None
    effective_date: RequiredDate


class DocumentUpdate(BaseModel):
    title: DocTitle | None = None
    department: str | None = None
    category: str | None = None
    version: str | None = None
    effective_date: date | None = None
    status: DocStatus | None = None

    @field_validator("effective_date")
    @classmethod
    def _date_cannot_be_cleared(cls, value: date | None) -> date:
        # only runs when the field is sent: omitting it keeps the current date, sending null is rejected
        return require_date(value)


class KnowledgeFactOut(BaseModel):
    id: int
    document_id: int
    document_title: str
    department: str
    fact_type: str
    subject: str
    value_text: str
    value_numeric: float | None
    unit: str | None
    sentence: str
    is_outdated: bool
    effective_date: date | None


class OutdatedItemOut(BaseModel):
    id: int
    document_id: int
    document_title: str
    department: str
    statement: str
    current_statement: str | None
    newer_document_id: int | None
    newer_document_title: str | None
    reason: str
    detection_method: str
    confidence: float
    severity: Severity
    status: FindingStatus
    detected_at: datetime


class ConflictOut(BaseModel):
    id: int
    document_a_id: int
    document_a_title: str
    document_b_id: int
    document_b_title: str
    statement_a: str
    statement_b: str
    conflict_type: str
    similarity: float
    explanation: str
    severity: Severity
    status: FindingStatus
    detected_at: datetime


class DocumentDetailOut(DocumentOut):
    content_text: str
    facts: list[KnowledgeFactOut]
    outdated_items: list[OutdatedItemOut]
    conflicts: list[ConflictOut]


class AnalysisResult(BaseModel):
    documents_analyzed: int
    outdated_found: int
    conflicts_found: int
    dependencies_found: int
    actions_created: int
    duration_ms: int


class StatusUpdate(BaseModel):
    status: FindingStatus


# ---------------- Search / assistant ----------------
class SearchResult(BaseModel):
    chunk_id: int
    document_id: int
    document_title: str
    department: str
    text: str
    score: float
    document_status: DocStatus
    effective_date: date | None


class AskIn(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    # Previous questions in the chat (oldest first) so follow-ups like "and international?" work.
    history: list[str] = Field(default_factory=list, max_length=10)


class AssistantAnswer(BaseModel):
    answer: str
    confidence: float
    sources: list[SearchResult]
    warnings: list[str]
    # "extractive" = quoted sentences; otherwise the name of the LLM that wrote the answer
    generated_by: str = "extractive"


class GlobalSearchOut(BaseModel):
    documents: list[DocumentOut]
    outdated: list[OutdatedItemOut]
    conflicts: list[ConflictOut]


# ---------------- Graph / risk ----------------
class GraphNode(BaseModel):
    id: int
    title: str
    department: str
    status: DocStatus
    risk_level: Severity
    outdated_count: int


class GraphEdge(BaseModel):
    id: int
    source: int
    target: int
    relation_type: str
    strength: float


class GraphOut(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class ImpactItem(BaseModel):
    id: int
    title: str
    department: str
    relation_type: str
    depth: int


class ImpactOut(BaseModel):
    document_id: int
    affected: list[ImpactItem]


class DepartmentRisk(BaseModel):
    department: str
    score: float
    documents: int
    findings: int


class DocumentRisk(BaseModel):
    id: int
    title: str
    department: str
    risk_score: float
    risk_level: Severity
    outdated_count: int
    conflict_count: int
    dependent_count: int
    factors: list[str]


class RiskOverview(BaseModel):
    overall_score: float
    by_department: list[DepartmentRisk]
    documents: list[DocumentRisk]


# ---------------- Actions / notifications / audit ----------------
class ActionOut(BaseModel):
    id: int
    title: str
    description: str
    source_type: str
    source_id: int | None
    document_id: int | None
    document_title: str | None
    assigned_to: UserRef | None
    priority: Severity
    status: ActionStatus
    due_date: date | None
    created_at: datetime
    completed_at: datetime | None


class ActionCreate(BaseModel):
    title: str = Field(min_length=3, max_length=300)
    description: str = ""
    document_id: int | None = None
    assigned_to_id: int | None = None
    priority: Severity = "medium"
    due_date: date | None = None


class ActionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=300)
    description: str | None = None
    status: ActionStatus | None = None
    assigned_to_id: int | None = None
    priority: Severity | None = None
    due_date: date | None = None


class NotificationOut(ORMModel):
    id: int
    title: str
    message: str
    type: str
    link: str | None
    is_read: bool
    created_at: datetime


class AuditLogOut(BaseModel):
    id: int
    user_name: str | None
    action: str
    entity_type: str
    entity_id: int | None
    details: dict[str, Any]
    created_at: datetime


# ---------------- Dashboard ----------------
class DeptCount(BaseModel):
    department: str
    count: int


class TrendPoint(BaseModel):
    date: str
    outdated: int
    conflicts: int


class LevelCount(BaseModel):
    level: Severity
    count: int


class TopRiskDoc(BaseModel):
    id: int
    title: str
    department: str
    risk_score: float
    risk_level: Severity


class DashboardStats(BaseModel):
    total_documents: int
    processed_documents: int
    outdated_count: int
    conflict_count: int
    open_actions: int
    high_risk_documents: int
    knowledge_health_score: float
    documents_by_department: list[DeptCount]
    findings_trend: list[TrendPoint]
    risk_distribution: list[LevelCount]
    top_risk_documents: list[TopRiskDoc]
    recent_activity: list[AuditLogOut]


# ---------------- Settings / integrations / demo ----------------
class AppSettingsSchema(BaseModel):
    similarity_threshold: float = Field(default=0.6, ge=0.3, le=0.99)
    duplicate_threshold: float = Field(default=0.9, ge=0.5, le=1.0)
    stale_after_days: int = Field(default=730, ge=30, le=3650)
    auto_analyze: bool = True
    notify_on_critical: bool = True


class IntegrationConfig(BaseModel):
    url: str | None = None


class IntegrationCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    type: Literal["web_url", "api_push"]
    config: IntegrationConfig = IntegrationConfig()
    department: str = Field(min_length=1, max_length=100)
    category: str = Field(min_length=1, max_length=100)


class IntegrationUpdate(BaseModel):
    status: Literal["active", "paused"]


class IntegrationOut(ORMModel):
    id: int
    name: str
    type: str
    status: str
    config: dict[str, Any]
    department: str
    category: str
    last_sync_at: datetime | None
    documents_synced: int
    last_error: str | None
    api_key: str | None
    created_at: datetime


class PushDocumentIn(BaseModel):
    title: str = Field(min_length=2, max_length=300)
    content: str = Field(min_length=10)
    effective_date: date | None = None
    version: str | None = None


class DemoRequestIn(BaseModel):
    full_name: PersonName
    email: ComEmail
    company: CompanyName
    job_role: JobDomain                # chosen from the Job domain dropdown
    company_size: CompanySize          # only the options offered in the form
    message: str | None = Field(default=None, max_length=2000)


class DemoRequestOut(ORMModel):
    id: int
    full_name: str
    email: str
    company: str
    job_role: str
    company_size: str
    message: str | None
    status: Literal["new", "contacted", "closed"]
    created_at: datetime


class DemoStatusUpdate(BaseModel):
    status: Literal["new", "contacted", "closed"]
