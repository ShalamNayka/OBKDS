"""Document management: upload, list, view, edit, delete, analyse, download."""
from datetime import date
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, PlainTextResponse, Response
from sqlalchemy import delete, func, or_, select, update

from ..config import get_settings
from ..deps import CurrentUser, DbSession, EditorUser, ManagerUser
from ..models import Conflict, CorrectiveAction, Dependency, Document, KnowledgeFact, OutdatedItem
from ..schemas import (
    DATE_REQUIRED,
    AnalysisResult,
    DocumentDetailOut,
    DocumentOut,
    DocumentUpdate,
    Paginated,
    TextDocumentIn,
    check_doc_title,
)
from ..services.analyzer import analyze_all, analyze_document, refresh_after_status_change
from ..services.common import log_action
from ..services.documents import create_document, save_upload
from ..services.extraction import SUPPORTED_EXTENSIONS, ExtractionError, extract_text
from ..services.serializers import conflict_out, document_out, documents_out, fact_out, outdated_out

router = APIRouter(tags=["documents"])


def _get_doc(db: DbSession, doc_id: int) -> Document:
    doc = db.get(Document, doc_id)
    if not doc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Document not found")
    return doc


@router.get("/api/documents", response_model=Paginated[DocumentOut])
def list_documents(
    db: DbSession,
    _: CurrentUser,
    search: str | None = None,
    department: str | None = None,
    status_: Annotated[str | None, Query(alias="status")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> Paginated[DocumentOut]:
    q = select(Document)
    if search:
        like = f"%{search.lower()}%"
        q = q.where(or_(func.lower(Document.title).like(like), func.lower(Document.category).like(like)))
    if department:
        q = q.where(Document.department == department)
    if status_:
        q = q.where(Document.status == status_)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    docs = db.scalars(q.order_by(Document.updated_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return Paginated(items=documents_out(db, docs), total=total, page=page, page_size=page_size)


@router.get("/api/documents/departments", response_model=list[str])
def list_departments(db: DbSession, _: CurrentUser) -> list[str]:
    return sorted(set(db.scalars(select(Document.department))))


@router.post("/api/documents/upload", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_document(
    db: DbSession,
    user: EditorUser,
    file: Annotated[UploadFile, File()],
    department: Annotated[str, Form(min_length=1)],
    category: Annotated[str, Form(min_length=1)],
    title: Annotated[str | None, Form()] = None,
    version: Annotated[str | None, Form()] = None,
    effective_date: Annotated[date | None, Form()] = None,
) -> DocumentOut:
    # Same rules as pasted text (TextDocumentIn): title of 2+ characters and a mandatory date.
    problems = []
    try:
        title = check_doc_title(title or "")
    except ValueError as exc:
        problems.append({"type": "value_error", "loc": ("body", "title"), "msg": str(exc), "input": None})
    if effective_date is None:
        problems.append({"type": "value_error", "loc": ("body", "effective_date"), "msg": DATE_REQUIRED, "input": None})
    if problems:
        raise RequestValidationError(problems)
    filename = file.filename or "document"
    extension = Path(filename).suffix.lower().lstrip(".")
    if extension not in SUPPORTED_EXTENSIONS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unsupported file type. Please upload a PDF, DOCX or TXT file.")
    data = await file.read()
    if len(data) > get_settings().max_upload_mb * 1024 * 1024:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"File exceeds {get_settings().max_upload_mb} MB")
    try:
        content = extract_text(data, extension)
    except ExtractionError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from exc
    path = save_upload(data, extension)
    doc = create_document(
        db, user=user, title=title, content=content,
        department=department, category=category, file_type=extension, source="upload", version=version,
        effective_date=effective_date, filename=filename, file_path=path,
    )
    return document_out(db, doc)


@router.post("/api/documents/text", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def create_text_document(body: TextDocumentIn, db: DbSession, user: EditorUser) -> DocumentOut:
    doc = create_document(
        db, user=user, title=body.title, content=body.content.strip(), department=body.department,
        category=body.category, file_type="text", source="text", version=body.version,
        effective_date=body.effective_date,
    )
    return document_out(db, doc)


@router.get("/api/documents/{doc_id}", response_model=DocumentDetailOut)
def get_document(doc_id: int, db: DbSession, _: CurrentUser) -> DocumentDetailOut:
    doc = _get_doc(db, doc_id)
    facts = db.scalars(select(KnowledgeFact).where(KnowledgeFact.document_id == doc.id).order_by(KnowledgeFact.id)).all()
    outdated = db.scalars(
        select(OutdatedItem).where(or_(OutdatedItem.document_id == doc.id, OutdatedItem.newer_document_id == doc.id))
        .order_by(OutdatedItem.detected_at.desc())
    ).all()
    conflicts = db.scalars(
        select(Conflict).where(or_(Conflict.document_a_id == doc.id, Conflict.document_b_id == doc.id))
    ).all()
    base = document_out(db, doc)
    return DocumentDetailOut(
        **base.model_dump(), content_text=doc.content_text, facts=[fact_out(f) for f in facts],
        outdated_items=[outdated_out(o) for o in outdated], conflicts=[conflict_out(c) for c in conflicts],
    )


@router.patch("/api/documents/{doc_id}", response_model=DocumentOut)
def update_document(doc_id: int, body: DocumentUpdate, db: DbSession, user: EditorUser) -> DocumentOut:
    doc = _get_doc(db, doc_id)
    changes = body.model_dump(exclude_unset=True)
    for key, value in changes.items():
        setattr(doc, key, value.strip() if isinstance(value, str) else value)
    log_action(db, user, "update", "document", doc.id, {"fields": list(changes)})
    db.commit()
    # Effective date or archive status changes which document is "newer" -> re-analyse.
    if {"effective_date", "status"} & set(changes):
        analyze_document(db, doc, user)
        if changes.get("status") == "archived":
            refresh_after_status_change(db)
            db.commit()
    return document_out(db, doc)


@router.delete("/api/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(doc_id: int, db: DbSession, user: ManagerUser) -> Response:
    doc = _get_doc(db, doc_id)
    if doc.file_path:
        Path(doc.file_path).unlink(missing_ok=True)
    log_action(db, user, "delete", "document", doc.id, {"title": doc.title})
    # Remove findings and graph edges that involve this document.
    db.execute(delete(OutdatedItem).where(or_(OutdatedItem.document_id == doc.id, OutdatedItem.newer_document_id == doc.id)))
    db.execute(delete(Conflict).where(or_(Conflict.document_a_id == doc.id, Conflict.document_b_id == doc.id)))
    db.execute(delete(Dependency).where(or_(Dependency.source_document_id == doc.id, Dependency.target_document_id == doc.id)))
    db.execute(update(CorrectiveAction).where(CorrectiveAction.document_id == doc.id).values(document_id=None))
    db.delete(doc)
    db.flush()
    refresh_after_status_change(db)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/api/documents/{doc_id}/download", response_model=None)
def download_document(doc_id: int, db: DbSession, _: CurrentUser) -> FileResponse | PlainTextResponse:
    doc = _get_doc(db, doc_id)
    if doc.file_path and Path(doc.file_path).exists():
        return FileResponse(doc.file_path, filename=doc.filename or f"{doc.title}.{doc.file_type}")
    safe = "".join(ch for ch in doc.title if ch.isalnum() or ch in " -_").strip() or "document"
    return PlainTextResponse(
        doc.content_text, headers={"Content-Disposition": f'attachment; filename="{safe}.txt"'}
    )


@router.post("/api/documents/{doc_id}/analyze", response_model=AnalysisResult)
def analyze_one(doc_id: int, db: DbSession, user: EditorUser) -> AnalysisResult:
    return analyze_document(db, _get_doc(db, doc_id), user, reingest=True)


@router.post("/api/analysis/run", response_model=AnalysisResult)
def analyze_everything(db: DbSession, user: EditorUser, reingest: bool = False) -> AnalysisResult:
    """Re-run detection for all documents. `?reingest=true` also rebuilds sentences and embeddings."""
    return analyze_all(db, user, reingest=reingest)
