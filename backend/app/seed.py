"""Demo data: users, sample business documents, a demo request and integrations.

Runs automatically on first startup (only when the users table is empty).
Run manually with:  python -m app.seed
"""
import json
import logging
import secrets
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import func, select

from .config import BASE_DIR
from .database import SessionLocal
from .models import DemoRequest, Document, Integration, User
from .security import hash_password
from .services.analyzer import analyze_all, ingest_document
from .services.common import log_action

logger = logging.getLogger(__name__)
SAMPLE_DIR = Path(BASE_DIR) / "sample_data"

USERS = [
    ("admin@obkds.com", "Admin@123", "Asha Admin", "admin", "Compliance"),
    ("manager@obkds.com", "Manager@123", "Mohan Manager", "manager", "Customer Service"),
    ("analyst@obkds.com", "Analyst@123", "Anita Analyst", "analyst", "Human Resources"),
    ("viewer@obkds.com", "Viewer@123", "Vikram Viewer", "viewer", "Finance"),
]


def seed(force: bool = False) -> bool:
    with SessionLocal() as db:
        if not force and (db.scalar(select(func.count()).select_from(User)) or 0) > 0:
            return False
        logger.info("Seeding demo data...")
        users: dict[str, User] = {}
        for email, password, name, role, dept in USERS:
            user = User(email=email, full_name=name, hashed_password=hash_password(password), role=role, department=dept)
            db.add(user)
            users[email] = user
        db.flush()

        manifest = json.loads((SAMPLE_DIR / "manifest.json").read_text(encoding="utf-8"))
        for entry in manifest:
            text = (SAMPLE_DIR / entry["file"]).read_text(encoding="utf-8")
            owner = users.get(entry["owner"])
            doc = Document(
                title=entry["title"], filename=entry["file"], file_type="txt", department=entry["department"],
                category=entry["category"], version=entry["version"],
                effective_date=date.fromisoformat(entry["effective_date"]), source="upload", content_text=text,
                owner_id=owner.id if owner else None,
            )
            db.add(doc)
            db.flush()
            ingest_document(db, doc)
            log_action(db, owner, "upload", "document", doc.id, {"title": doc.title, "source": "seed"})

        db.add(DemoRequest(
            full_name="Priya Sharma", email="priya.sharma@example.com", company="Northwind Retail",
            job_role="Management", company_size="1001-5000",
            message="We have thousands of SOPs across stores and want to find outdated ones.",
        ))
        db.add(Integration(
            name="Policy CMS webhook", type="api_push", config={}, department="Compliance", category="Policy",
            api_key=secrets.token_urlsafe(24),
        ))
        db.commit()

        result = analyze_all(db, users["admin@obkds.com"])
        # Spread detection dates over the last days so the dashboard trend chart is readable.
        from .models import Conflict, OutdatedItem, utcnow

        for i, item in enumerate(db.scalars(select(OutdatedItem).order_by(OutdatedItem.id))):
            item.detected_at = utcnow() - timedelta(days=(i * 3) % 12)
        for i, conflict in enumerate(db.scalars(select(Conflict).order_by(Conflict.id))):
            conflict.detected_at = utcnow() - timedelta(days=(i * 2) % 10)
        db.commit()
        logger.info("Seed complete: %s", result.model_dump())
        return True


if __name__ == "__main__":
    import sys

    from .init_db import init_db

    logging.basicConfig(level=logging.INFO)
    init_db()
    print("Seeded" if seed(force="--force" in sys.argv) else "Database already has users - skipped (use --force)")
