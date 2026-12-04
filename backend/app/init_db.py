"""Create/upgrade the database schema.

- PostgreSQL: enable the pgvector extension and run Alembic migrations
  (`alembic upgrade head`) so the schema always matches the migration files.
- SQLite (automated tests only): create the tables directly from the models.
"""
import logging
from pathlib import Path

from sqlalchemy import text

from .config import BASE_DIR
from .database import Base, engine

logger = logging.getLogger(__name__)


def init_db() -> None:
    if engine.dialect.name == "postgresql":
        from alembic import command
        from alembic.config import Config

        with engine.begin() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        cfg = Config(str(Path(BASE_DIR) / "alembic.ini"))
        cfg.set_main_option("script_location", str(Path(BASE_DIR) / "alembic"))
        cfg.attributes["skip_logging"] = True  # keep the app's logging configuration
        command.upgrade(cfg, "head")
        logger.info("Database migrated to latest version")
    else:
        from . import models  # noqa: F401 - registers the tables

        Base.metadata.create_all(engine)
