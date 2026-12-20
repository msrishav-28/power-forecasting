from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.db.models import LlmInsightRecord, PredictionRecord


def build_hash(payload: dict[str, Any]) -> str:
    serialized = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def get_prediction_cache(
    db: Session,
    prediction_type: str,
    cache_key: str,
    max_age_minutes: int | None = None,
) -> PredictionRecord | None:
    statement = select(PredictionRecord).where(
        PredictionRecord.prediction_type == prediction_type,
        PredictionRecord.cache_key == cache_key,
    ).order_by(PredictionRecord.computed_at.desc())
    record = db.scalar(statement)
    if record is None:
        return None
    if max_age_minutes is not None:
        cutoff = _utc_now() - timedelta(minutes=max_age_minutes)
        if _as_utc(record.computed_at) < cutoff:
            return None
    return record

def _prediction_upsert(db: Session, prediction_type: str, cache_key: str, subject_id: str | None, result: dict[str, Any]) -> PredictionRecord:
    values = {
        "prediction_type": prediction_type,
        "cache_key": cache_key,
        "subject_id": subject_id,
        "result": result,
        "computed_at": _utc_now(),
    }
    dialect_name = db.get_bind().dialect.name
    if dialect_name == "postgresql":
        insert_statement = postgresql_insert(PredictionRecord).values(values)
        inserted = insert_statement.excluded
        statement = insert_statement.on_conflict_do_update(
            index_elements=[PredictionRecord.cache_key],
            set_={
                "prediction_type": inserted.prediction_type,
                "subject_id": inserted.subject_id,
                "result": inserted.result,
                "computed_at": inserted.computed_at,
            },
        )
    else:
        insert_statement = sqlite_insert(PredictionRecord).values(values)
        inserted = insert_statement.excluded
        statement = insert_statement.on_conflict_do_update(
            index_elements=[PredictionRecord.cache_key],
            set_={
                "prediction_type": inserted.prediction_type,
                "subject_id": inserted.subject_id,
                "result": inserted.result,
                "computed_at": inserted.computed_at,
            },
        )
    db.execute(statement)
    db.commit()
    record = db.scalar(
        select(PredictionRecord).where(
            PredictionRecord.prediction_type == prediction_type,
            PredictionRecord.cache_key == cache_key,
        )
    )
    if record is None:
        raise RuntimeError("Prediction cache upsert returned no record")
    db.refresh(record)
    return record


def upsert_prediction_cache(db: Session, prediction_type: str, cache_key: str, subject_id: str | None, result: dict[str, Any]) -> dict[str, Any]:
    record = _prediction_upsert(db, prediction_type, cache_key, subject_id, result)
    return record.result


def prune_expired_llm_insights(db: Session, limit: int = 500) -> int:
    now = _utc_now()
    expired_ids = db.scalars(
        select(LlmInsightRecord.id)
        .where(LlmInsightRecord.expires_at <= now)
        .order_by(LlmInsightRecord.expires_at.asc())
        .limit(limit)
    ).all()
    if not expired_ids:
        return 0
    db.query(LlmInsightRecord).filter(LlmInsightRecord.id.in_(expired_ids)).delete(synchronize_session=False)
    db.commit()
    return len(expired_ids)


def get_llm_cache(db: Session, context_hash: str) -> LlmInsightRecord | None:
    record = db.scalar(select(LlmInsightRecord).where(LlmInsightRecord.context_hash == context_hash))
    if record and _as_utc(record.expires_at) > _utc_now():
        return record
    return None


def upsert_llm_cache(db: Session, context_hash: str, scope: str, prompt: str, insight: str, ttl_hours: int) -> LlmInsightRecord:
    prune_expired_llm_insights(db)
    expires_at = _utc_now() + timedelta(hours=ttl_hours)
    values = {
        "context_hash": context_hash,
        "scope": scope,
        "prompt": prompt,
        "insight": insight,
        "expires_at": expires_at,
    }
    dialect_name = db.get_bind().dialect.name
    if dialect_name == "postgresql":
        insert_statement = postgresql_insert(LlmInsightRecord).values(values)
        inserted = insert_statement.excluded
        statement = insert_statement.on_conflict_do_update(
            index_elements=[LlmInsightRecord.context_hash],
            set_={
                "scope": inserted.scope,
                "prompt": inserted.prompt,
                "insight": inserted.insight,
                "expires_at": inserted.expires_at,
            },
        )
    else:
        insert_statement = sqlite_insert(LlmInsightRecord).values(values)
        inserted = insert_statement.excluded
        statement = insert_statement.on_conflict_do_update(
            index_elements=[LlmInsightRecord.context_hash],
            set_={
                "scope": inserted.scope,
                "prompt": inserted.prompt,
                "insight": inserted.insight,
                "expires_at": inserted.expires_at,
            },
        )
    db.execute(statement)
    db.commit()
    record = db.scalar(select(LlmInsightRecord).where(LlmInsightRecord.context_hash == context_hash))
    if record is None:
        raise RuntimeError("LLM cache upsert returned no record")
    db.refresh(record)
    return record
