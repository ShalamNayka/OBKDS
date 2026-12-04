"""Integrations: bring knowledge in from other systems.

- web_url  : OBKDS downloads a web page / intranet page / PDF link, extracts the
             text and keeps a document in sync with it ("Sync now").
- api_push : external systems (a CMS, SharePoint flow, Zapier, a script) send
             documents to POST /api/integrations/{id}/push with a secret API key.
"""
import secrets
from datetime import date
from typing import Annotated
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Header, HTTPException, status
from fastapi.responses import Response
from sqlalchemy import select

from ..deps import CurrentUser, DbSession, EditorUser, ManagerUser
from ..models import Document, Integration, utcnow
from ..schemas import DocumentOut, IntegrationCreate, IntegrationOut, IntegrationUpdate, PushDocumentIn
from ..services.analyzer import analyze_document
from ..services.common import log_action
from ..services.documents import create_document
from ..services.extraction import ExtractionError, extract_html, extract_pdf, normalize_whitespace
from ..services.serializers import document_out

router = APIRouter(tags=["integrations"])
MAX_BYTES = 10 * 1024 * 1024


def _get(db: DbSession, integration_id: int) -> Integration:
    integ = db.get(Integration, integration_id)
    if not integ:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Integration not found")
    return integ


@router.get("/api/integrations", response_model=list[IntegrationOut])
def list_integrations(db: DbSession, _: CurrentUser) -> list[Integration]:
    return list(db.scalars(select(Integration).order_by(Integration.created_at.desc())))


@router.post("/api/integrations", response_model=IntegrationOut, status_code=status.HTTP_201_CREATED)
def create_integration(body: IntegrationCreate, db: DbSession, user: ManagerUser) -> Integration:
    if body.type == "web_url":
        url = body.config.url or ""
        if urlparse(url).scheme not in ("http", "https") or not urlparse(url).netloc:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Please provide a valid http(s) URL")
    integ = Integration(
        name=body.name.strip(), type=body.type, config=body.config.model_dump(exclude_none=True),
        department=body.department, category=body.category,
        api_key=secrets.token_urlsafe(24) if body.type == "api_push" else None,
    )
    db.add(integ)
    db.flush()
    log_action(db, user, "create", "integration", integ.id, {"name": integ.name, "type": integ.type})
    db.commit()
    return integ


def _fetch_url(url: str) -> tuple[str, str | None]:
    """Download a URL and return (text, title)."""
    headers = {"User-Agent": "OBKDS-Knowledge-Sync/1.0"}
    with httpx.Client(timeout=20, follow_redirects=True, headers=headers) as client:
        resp = client.get(url)
        resp.raise_for_status()
        if len(resp.content) > MAX_BYTES:
            raise ExtractionError("Remote file is larger than 10 MB")
        ctype = resp.headers.get("content-type", "").lower()
        if "pdf" in ctype or url.lower().endswith(".pdf"):
            return normalize_whitespace(extract_pdf(resp.content)), None
        if "html" in ctype:
            text, title = extract_html(resp.text)
            return normalize_whitespace(text), title
        return normalize_whitespace(resp.text), None


@router.post("/api/integrations/{integration_id}/sync", response_model=IntegrationOut)
def sync_integration(integration_id: int, db: DbSession, user: EditorUser) -> Integration:
    integ = _get(db, integration_id)
    if integ.type != "web_url":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Only web URL integrations can be synced; API push "
                                                         "integrations receive documents automatically.")
    if integ.status == "paused":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Integration is paused")
    url = integ.config.get("url", "")
    try:
        text, page_title = _fetch_url(url)
        if len(text) < 20:
            raise ExtractionError("No readable text found at this URL")
    except (httpx.HTTPError, ExtractionError) as exc:
        integ.status = "error"
        integ.last_error = str(exc)[:500]
        integ.last_sync_at = utcnow()
        log_action(db, user, "sync_failed", "integration", integ.id, {"error": integ.last_error})
        db.commit()
        return integ

    existing = db.scalar(select(Document).where(Document.integration_id == integ.id))
    if existing:
        if existing.content_text != text:
            existing.content_text = text
            try:
                existing.version = str(round(float(existing.version) + 0.1, 1))
            except ValueError:
                existing.version = f"{existing.version}+"
            existing.effective_date = date.today()
            db.commit()
            analyze_document(db, existing, user, reingest=True)
    else:
        create_document(
            db, user=user, title=page_title or integ.name, content=text, department=integ.department,
            category=integ.category, file_type="web", source="integration", effective_date=date.today(),
            filename=url, integration_id=integ.id,
        )
        integ.documents_synced += 1
    integ.status = "active"
    integ.last_error = None
    integ.last_sync_at = utcnow()
    log_action(db, user, "sync", "integration", integ.id, {"url": url})
    db.commit()
    return integ


@router.patch("/api/integrations/{integration_id}", response_model=IntegrationOut)
def update_integration(integration_id: int, body: IntegrationUpdate, db: DbSession, user: ManagerUser) -> Integration:
    integ = _get(db, integration_id)
    integ.status = body.status
    log_action(db, user, "update", "integration", integ.id, {"status": body.status})
    db.commit()
    return integ


@router.delete("/api/integrations/{integration_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_integration(integration_id: int, db: DbSession, user: ManagerUser) -> Response:
    integ = _get(db, integration_id)
    log_action(db, user, "delete", "integration", integ.id, {"name": integ.name})
    db.delete(integ)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/api/integrations/{integration_id}/push", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def push_document(
    integration_id: int,
    body: PushDocumentIn,
    db: DbSession,
    x_integration_key: Annotated[str | None, Header()] = None,
) -> DocumentOut:
    integ = db.get(Integration, integration_id)
    if not integ or integ.type != "api_push" or not integ.api_key or not x_integration_key \
            or not secrets.compare_digest(integ.api_key, x_integration_key):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid integration or API key")
    if integ.status == "paused":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Integration is paused")
    doc = create_document(
        db, user=None, title=body.title, content=body.content.strip(), department=integ.department,
        category=integ.category, file_type="text", source="integration", version=body.version,
        effective_date=body.effective_date, integration_id=integ.id,
    )
    integ.documents_synced += 1
    integ.last_sync_at = utcnow()
    db.commit()
    return document_out(db, doc)
