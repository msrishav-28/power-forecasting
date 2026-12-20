from __future__ import annotations

import os
import warnings
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import delete


REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"


@pytest.fixture(scope="session")
def test_database(tmp_path_factory: pytest.TempPathFactory) -> Iterator[dict[str, object]]:
    test_dir = tmp_path_factory.mktemp("powergrid-tests")
    postgres_url = os.environ.pop("TEST_POSTGRES_URL", "")
    database_url = postgres_url or f"sqlite:///{(test_dir / 'powergrid-test.db').as_posix()}"
    os.environ["DATABASE_URL"] = database_url
    os.environ["OPERATOR_USERNAME"] = "test_operator"
    os.environ["OPERATOR_PASSWORD"] = "test-password-123"
    os.environ["AUTH_SECRET_KEY"] = "test-auth-secret-key-at-least-32-bytes"
    os.environ["MODEL_PROFILE"] = "core"
    os.environ["MODEL_MEMORY_LIMIT_MB"] = "768"
    os.environ["RATE_LIMIT_ENABLED"] = "true"
    os.environ["GEMINI_DAILY_CALL_CAP"] = "500"

    from app.core.config import get_settings
    from app.db import session as db_session
    from app.db import models  # noqa: F401

    get_settings.cache_clear()
    alembic_ini = BACKEND_ROOT / "alembic.ini"
    cfg = Config(str(alembic_ini))
    cfg.set_main_option("path_separator", "os")
    cfg.set_main_option("prepend_sys_path", str(BACKEND_ROOT))
    cfg.set_main_option("sqlalchemy.url", db_session.DATABASE_URL)
    command.upgrade(cfg, "head")
    models.Base.metadata.create_all(db_session.engine)

    from app.services.database_seed import seed_reference_data

    with db_session.SessionLocal() as db:
        seed_reference_data(db)

    yield {
        "database_url": database_url,
        "test_dir": test_dir,
        "backend_root": BACKEND_ROOT,
    }

    db_session.engine.dispose()


@pytest.fixture
def clean_db(test_database: dict[str, object]) -> Iterator[object]:
    from app.core.rate_limit import reset_rate_limiter
    from app.db import session as db_session
    from app.db.models import Base

    with db_session.SessionLocal() as db:
        for table in reversed(Base.metadata.sorted_tables):
            db.execute(delete(table))
        db.commit()

        from app.services.database_seed import seed_reference_data

        seed_reference_data(db)
        reset_rate_limiter()
        db.rollback()
        yield db


@pytest.fixture
def client(test_database: dict[str, object]) -> Iterator[TestClient]:
    from app.core.config import get_settings
    from app.core.rate_limit import reset_rate_limiter
    from app.services.data_service import clear_frames_cache

    get_settings.cache_clear()
    clear_frames_cache()
    reset_rate_limiter()

    from app.main import app

    try:
        from pandas.errors import Pandas4Warning
    except ImportError:
        Pandas4Warning = Warning

    with warnings.catch_warnings():
        warnings.simplefilter("ignore", Pandas4Warning)
        with TestClient(app) as test_client:
            yield test_client


@pytest.fixture
def auth_headers(client: TestClient) -> dict[str, str]:
    response = client.post(
        "/api/auth/login",
        json={"username": "test_operator", "password": "test-password-123"},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
