"""Test setup.

Tests use a temporary SQLite database and the offline hashing embedder, so they
run fast and without PostgreSQL or internet. The environment variables must be
set BEFORE the app is imported.
"""
import os
import tempfile
from pathlib import Path

_tmp = Path(tempfile.mkdtemp(prefix="obkds-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{(_tmp / 'test.db').as_posix()}"
os.environ["EMBEDDING_MODEL"] = os.environ.get("TEST_EMBEDDING_MODEL", "hashing")
os.environ["SEED_ON_STARTUP"] = "false"
os.environ["LLM_API_KEY"] = ""  # never call a real LLM from tests (tests mock it)
os.environ["UPLOAD_DIR"] = str(_tmp / "uploads")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.security import hash_password  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        db.add(User(email="admin@test.com", full_name="Test Admin", hashed_password=hash_password("Admin@123"),
                    role="admin", department="Compliance"))
        db.add(User(email="viewer@test.com", full_name="Test Viewer", hashed_password=hash_password("Viewer@123"),
                    role="viewer"))
        db.commit()
    yield


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture
def admin_headers(client):
    return _login(client, "admin@test.com", "Admin@123")


@pytest.fixture
def viewer_headers(client):
    return _login(client, "viewer@test.com", "Viewer@123")
