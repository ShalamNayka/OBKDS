"""Creating documents (shared by upload, paste-text and integrations)."""
from __future__ import annotations

import uuid
from datetime import date
from pathlib import Path

from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import Document, User
from .analyzer import analyze_document, ingest_document
from .common import get_app_settings, log_action


def save_upload(data: bytes, extension: str) -> Path:
    upload_dir = get_settings().upload_dir
    upload_dir.mkdir(parents=True, exist_ok=True)
    path = upload_dir / f"{uuid.uuid4().hex}.{extension}"
    path.write_bytes(data)
    return path


def create_document(
    db: Session,
    *,
    user: User | None,
    title: str,
    content: str,
    department: str,
    category: str,
    file_type: str,
    source: str,
    version: str | None = None,
    effective_date: date | None = None,
    filename: str | None = None,
    file_path: Path | None = None,
    integration_id: int | None = None,
) -> Document:
    doc = Document(
        title=title.strip(), content_text=content, department=department.strip(), category=category.strip(),
        file_type=file_type, source=source, version=(version or "1.0").strip(), effective_date=effective_date,
        filename=filename, file_path=str(file_path) if file_path else None,
        owner_id=user.id if user else None, integration_id=integration_id,
    )
    db.add(doc)
    db.flush()
    ingest_document(db, doc)
    log_action(db, user, "upload", "document", doc.id, {"title": doc.title, "source": source})
    db.commit()
    if get_app_settings(db).auto_analyze:
        analyze_document(db, doc, user)
    db.refresh(doc)
    return doc
