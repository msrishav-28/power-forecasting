import math
import time
from collections import deque
from collections.abc import Callable
from datetime import datetime, timezone
from ipaddress import ip_address
from threading import Lock

from fastapi import Depends, HTTPException, Request
from sqlalchemy import func, literal_column, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.models import DocumentRecord, PredictionRecord
from app.db.session import get_db
from app.schemas.common import RagChatRequest

_lock = Lock()
_buckets: dict[tuple, deque[float]] = {}
_last_cleanup = 0.0


def reset_rate_limiter() -> None:
    global _last_cleanup
    with _lock:
        _buckets.clear()
        _last_cleanup = 0.0


def _identity(request: Request, settings: Settings) -> str:
    subject = getattr(request.state, "operator", None)
    if subject:
        return f"user:{subject}"
    if settings.trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        if forwarded:
            try:
                return str(ip_address(forwarded))
            except ValueError:
                pass
    return request.client.host if request.client else "unknown"


def rate_limit(max_requests: int, window_seconds: int, now_fn: Callable[[], float] = time.monotonic):
    if max_requests < 1 or window_seconds < 1:
        raise ValueError("Rate limit and window must be positive")

    def check(request: Request, settings: Settings = Depends(get_settings)) -> None:
        global _last_cleanup
        if not settings.rate_limit_enabled:
            return
        path = getattr(request.scope.get("route"), "path", request.url.path)
        key = (request.method, path, _identity(request, settings), max_requests, window_seconds)
        with _lock:
            now = now_fn()
            if now - _last_cleanup >= 60:
                for old_key, hits in list(_buckets.items()):
                    if hits[-1] + old_key[-1] <= now:
                        del _buckets[old_key]
                _last_cleanup = now
            hits = _buckets.setdefault(key, deque())
            while hits and hits[0] <= now - window_seconds:
                hits.popleft()
            if len(hits) >= max_requests:
                retry = max(1, math.ceil(hits[0] + window_seconds - now))
                raise HTTPException(429, "Rate limit exceeded", headers={"Retry-After": str(retry)})
            hits.append(now)

    return check


def claim_daily_gemini_quota(db: Session, cap: int, now: datetime | None = None) -> bool:
    """Commit a reservation before making the external call, including across workers."""
    return _reserve_calls(db, cap, 1, now)


def reserve_rag_quota(
    payload: RagChatRequest,
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> None:
    # Validate the body before charging. Remote RAG can embed and then generate.
    if not (settings.gemini_api_key and settings.qdrant_url):
        return
    if not db.scalar(select(select(DocumentRecord).exists())):
        return
    if not _reserve_calls(db, settings.gemini_daily_call_cap, 2, None):
        raise HTTPException(429, "Daily Gemini quota exceeded")


def _reserve_calls(db: Session, cap: int, calls: int, now: datetime | None) -> bool:
    if cap < calls:
        return False
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    day = now.astimezone(timezone.utc).date().isoformat()
    table = PredictionRecord.__table__
    count = table.c.result["count"].as_integer()
    if db.get_bind().dialect.name == "postgresql":
        insert, build = pg_insert, func.jsonb_build_object
    else:
        insert, build = sqlite_insert, func.json_object
    statement = insert(table).values(
        prediction_type="quota", cache_key=f"gemini_daily:{day}", result={"count": calls},
    ).on_conflict_do_update(
        index_elements=[table.c.cache_key],
        set_={"result": build(literal_column("'count'"), count + calls), "computed_at": func.now()},
        where=(table.c.prediction_type == "quota") & (count <= cap - calls),
    ).returning(table.c.id)
    accepted = db.scalar(statement) is not None
    db.commit()
    return accepted
