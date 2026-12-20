from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from psycopg import errors as psycopg_errors

from app.core.config import get_settings
from app.db.models import (
    AssetRecord,
    CorridorRiskRecord,
    LlmInsightRecord,
    PredictionRecord,
)
from app.db.session import Base
from app.services.cache_service import (
    _utc_now,
    prune_expired_llm_insights,
    upsert_prediction_cache,
)
from app.services.database_seed import seed_reference_data


REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"


def test_alembic_upgrade_downgrade_round_trip(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    database_url = f"sqlite:///{(tmp_path / 'migration.db').as_posix()}"
    monkeypatch.setenv("DATABASE_URL", database_url)
    get_settings.cache_clear()

    cfg = Config(str(BACKEND_ROOT / "alembic.ini"))
    cfg.set_main_option("path_separator", "os")
    cfg.set_main_option("prepend_sys_path", str(BACKEND_ROOT))
    cfg.set_main_option("sqlalchemy.url", database_url)
    command.upgrade(cfg, "head")
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")


def test_seed_reference_data_uses_two_insert_queries(clean_db) -> None:
    statements: list[str] = []

    def before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith("INSERT"):
            statements.append(statement)

    engine = clean_db.get_bind()
    event.listen(engine, "before_cursor_execute", before_cursor_execute)
    try:
        seed_reference_data(clean_db)
    finally:
        event.remove(engine, "before_cursor_execute", before_cursor_execute)

    assert len(statements) <= 2

    clean_db.execute(select(AssetRecord).limit(1)).first()
    clean_db.execute(select(CorridorRiskRecord).limit(1)).first()

    before = clean_db.scalar(select(AssetRecord).order_by(AssetRecord.asset_id).limit(1))
    seed_reference_data(clean_db)
    after = clean_db.scalar(select(AssetRecord).order_by(AssetRecord.asset_id).limit(1))
    assert before.asset_id == after.asset_id


def test_concurrent_prediction_cache_upserts(test_database: dict[str, object]) -> None:
    from app.db.session import SessionLocal

    failures: list[BaseException] = []

    def upsert_once(index: int) -> None:
        try:
            with SessionLocal() as db:
                upsert_prediction_cache(
                    db=db,
                    prediction_type="rul",
                    cache_key="concurrent-cache-key",
                    subject_id="AST-001",
                    result={"index": index, "rul_days": 100.0},
                )
        except (IntegrityError, psycopg_errors.UniqueViolation) as exc:
            failures.append(exc)
        except BaseException as exc:
            failures.append(exc)

    with ThreadPoolExecutor(max_workers=8) as executor:
        list(executor.map(upsert_once, range(20)))

    assert failures == []
    with SessionLocal() as db:
        record = db.scalar(
            select(PredictionRecord).where(PredictionRecord.cache_key == "concurrent-cache-key")
        )
        assert record is not None


def test_prune_expired_llm_insights_preserves_unexpired_rows(clean_db) -> None:
    now = _utc_now()
    expired = LlmInsightRecord(
        context_hash="expired-context",
        scope="asset",
        prompt="expired",
        insight="expired",
        created_at=now - timedelta(hours=3),
        expires_at=now - timedelta(hours=1),
    )
    unexpired = LlmInsightRecord(
        context_hash="unexpired-context",
        scope="grid",
        prompt="current",
        insight="current",
        created_at=now - timedelta(hours=1),
        expires_at=now + timedelta(hours=1),
    )
    clean_db.add_all([expired, unexpired])
    clean_db.commit()

    assert prune_expired_llm_insights(clean_db) == 1
    assert clean_db.scalar(
        select(LlmInsightRecord).where(LlmInsightRecord.context_hash == "expired-context")
    ) is None
    assert clean_db.scalar(
        select(LlmInsightRecord).where(LlmInsightRecord.context_hash == "unexpired-context")
    ) is not None


@pytest.mark.parametrize(
    ("model", "values"),
    [
        (AssetRecord, {
            "asset_id": "BAD-VOLTAGE",
            "substation": "Test",
            "state": "ER",
            "voltage_kv": 0,
            "capacity_mva": 100,
            "age_years": 10.0,
            "manufacturer": "Test",
        }),
        (CorridorRiskRecord, {
            "segment_id": "BAD-NDVI",
            "current_ndvi": 1.5,
            "risk_label": "Critical",
            "ndvi_3m_delta": 0.0,
        }),
    ],
)
def test_check_constraints_reject_invalid_values(tmp_path: Path, model, values: dict) -> None:
    engine = create_engine(f"sqlite:///{(tmp_path / 'constraints.db').as_posix()}")
    try:
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            db.add(model(**values))
            with pytest.raises(IntegrityError):
                db.commit()
    finally:
        engine.dispose()
