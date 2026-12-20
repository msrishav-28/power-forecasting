from __future__ import annotations

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import jwt
import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.core.auth import ISSUER
from app.core.config import Settings
from app.core.rate_limit import claim_daily_gemini_quota, rate_limit


def test_production_settings_fail_fast() -> None:
    with pytest.raises(ValueError, match="frontend origins"):
        Settings(environment="production", frontend_origins=["*"], auth_secret_key="x" * 32)
    with pytest.raises(ValueError, match="AUTH_SECRET_KEY"):
        Settings(environment="production", frontend_origins=["https://example.com"], auth_secret_key="short")
    with pytest.raises(ValueError, match="AUTH_SECRET_KEY"):
        Settings(
            environment="production",
            frontend_origins=["https://example.com"],
            auth_secret_key=Settings.model_fields["auth_secret_key"].default,
        )


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("POST", "/api/predict/rul", {"asset_id": "AST-001"}),
        ("POST", "/api/predict/anomaly", {"asset_id": "AST-001"}),
        ("GET", "/api/forecast/load", None),
        ("POST", "/api/predict/outage-cause", {
            "hour_of_day": 14, "month": 7, "wind_speed": 8.5, "rainfall_mm": 12.0,
            "temperature": 34.2, "load_pct": 82.5, "line_age_years": 11.0, "voltage_kv": 400,
        }),
        ("POST", "/api/predict/dll", {
            "ambient_temp": 35.0, "wind_speed": 8.0, "solar_radiation": 700.0,
            "line_length_km": 100.0, "voltage_kv": 400,
        }),
        ("POST", "/api/predict/ndvi-risk", {"segment_id": "SEG-001"}),
        ("GET", "/api/forecast/corridor-ndvi", None),
        ("POST", "/api/llm/insight", {"scope": "asset", "context": {}, "prompt": "test"}),
        ("POST", "/api/chat/rag", {"question": "What outage pattern should engineers watch?"}),
        ("GET", "/api/auth/me", None),
    ],
)
def test_all_protected_routes_reject_missing_invalid_and_expired_tokens(
    client, method: str, path: str, body: dict | None,
) -> None:
    if method == "GET":
        missing = client.get(path)
    else:
        missing = client.post(path, json=body)
    assert missing.status_code == 401

    for token in ("not-a-jwt", make_expired_token("test_operator")):
        headers = {"Authorization": f"Bearer {token}"}
        response = client.get(path, headers=headers) if method == "GET" else client.post(path, json=body, headers=headers)
        assert response.status_code == 401


def make_expired_token(username: str) -> str:
    now = datetime.now(timezone.utc).replace(microsecond=0)
    payload = {
        "sub": username,
        "role": "operator",
        "iss": ISSUER,
        "iat": now - timedelta(hours=2),
        "exp": now - timedelta(hours=1),
    }
    return jwt.encode(payload, "test-auth-secret-key-at-least-32-bytes", algorithm="HS256")


def test_health_and_capabilities_do_not_leak_artifacts_or_secrets(client) -> None:
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert "loaded_artifacts" not in health.json()
    assert "rul_model.pkl" not in health.text

    capabilities = client.get("/api/capabilities")
    assert capabilities.status_code == 200
    payload = capabilities.json()
    assert "active_profile" in payload
    assert "models" in payload
    serialized = str(payload).lower()
    assert "auth_secret_key" not in serialized
    assert "gemini_api_key" not in serialized


@pytest.mark.parametrize("origin", ["http://localhost:5173"])
def test_cors_preflight_allowed_and_rejected(client, origin: str) -> None:
    allowed_get = client.options(
        "/api/predict/rul",
        headers={"Origin": origin, "Access-Control-Request-Method": "GET"},
    )
    allowed_post = client.options(
        "/api/predict/rul",
        headers={"Origin": origin, "Access-Control-Request-Method": "POST"},
    )
    assert allowed_get.status_code == 200
    assert allowed_post.status_code == 200
    assert origin in allowed_post.headers["access-control-allow-origin"]

    disallowed = client.options(
        "/api/predict/rul",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in disallowed.headers

    rejected_delete = client.options(
        "/api/predict/rul",
        headers={"Origin": origin, "Access-Control-Request-Method": "DELETE"},
    )
    assert "DELETE" not in rejected_delete.headers.get("access-control-allow-methods", "")


def test_payload_too_large_by_content_length(client) -> None:
    response = client.post("/api/predict/rul", content=b"x" * (64 * 1024 + 1))
    assert response.status_code == 413


def test_payload_too_large_by_chunked_stream(client) -> None:
    from app.main import app

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/api/predict/rul",
        "raw_path": b"/api/predict/rul",
        "query_string": b"",
        "headers": [(b"content-type", b"application/json")],
        "client": ("127.0.0.1", 12345),
        "server": ("testserver", 80),
    }
    chunks = [b"x" * (64 * 1024), b"x"]
    index = 0
    messages = []

    async def receive():
        nonlocal index
        body = chunks[index]
        index += 1
        return {"type": "http.request", "body": body, "more_body": index < len(chunks)}

    async def send(message):
        messages.append(message)

    import asyncio

    asyncio.run(app(scope, receive, send))
    start = next(message for message in messages if message["type"] == "http.response.start")
    assert start["status"] == 413


def test_rate_limiter_with_mock_clock_has_retry_after() -> None:
    now = [100.0]
    check = rate_limit(2, 60, now_fn=lambda: now[0])
    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/test",
        "route": None,
        "headers": [],
        "client": ("127.0.0.1", 1234),
        "server": ("testserver", 80),
        "scheme": "http",
        "query_string": b"",
    }
    request = Request(scope)
    settings = SimpleNamespace(rate_limit_enabled=True, trust_proxy_headers=False)
    check(request, settings)
    check(request, settings)
    with pytest.raises(HTTPException) as exc:
        check(request, settings)
    assert exc.value.status_code == 429
    assert exc.value.headers["Retry-After"] == "60"


def test_daily_gemini_quota_persists(clean_db) -> None:
    assert claim_daily_gemini_quota(clean_db, cap=1) is True
    assert claim_daily_gemini_quota(clean_db, cap=1) is False
