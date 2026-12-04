"""FastAPI application entry point.

Run locally with:  uvicorn app.main:app --reload
Interactive API documentation is generated automatically at /docs.
"""
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .config import get_settings
from .database import SessionLocal
from .routers import admin, auth, demo_requests, documents, findings, insights, integrations, knowledge, workflow
from .services.embeddings import get_embedder, get_reranker

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
settings = get_settings()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Runs once when the server starts: prepare database, load AI model, seed demo data."""
    from .init_db import init_db

    init_db()
    get_embedder()  # load the models now so the first request is fast
    get_reranker()
    if settings.seed_on_startup:
        from .seed import seed

        seed()
    from .services.analyzer import reindex_if_chunker_changed

    with SessionLocal() as db:
        if reindex_if_chunker_changed(db):
            logger.info("Re-indexed all documents with the new sentence splitter")
    yield


app = FastAPI(
    title="OBKDS - Outdated Business Knowledge Detection System",
    description="Detect outdated knowledge. Prevent incorrect business decisions.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    """422 response WITHOUT the submitted values: FastAPI echoes them by default,
    which would put passwords into responses and browser logs."""
    errors = [{k: v for k, v in e.items() if k not in ("input", "ctx", "url")} for e in exc.errors()]
    for e in errors:  # "Value error, Enter a valid..." -> "Enter a valid..."
        if isinstance(e.get("msg"), str) and e["msg"].startswith("Value error, "):
            e["msg"] = e["msg"][len("Value error, "):]
    return JSONResponse(status_code=422, content={"detail": jsonable_encoder(errors)})


for module in (auth, demo_requests, documents, knowledge, findings, insights, workflow, admin, integrations):
    app.include_router(module.router)


@app.get("/api/health", tags=["health"])
def health() -> dict[str, str]:
    db_status = "ok"
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        db_status = "unavailable"
    from .services import llm

    return {"status": "ok", "database": db_status, "embedding_model": get_embedder().name, "llm": llm.model_name()}
