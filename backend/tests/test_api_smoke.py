from __future__ import annotations

import pandas as pd


def test_health_endpoint(client) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert "loaded_artifacts" not in payload


def test_prediction_endpoints(client, auth_headers: dict[str, str]) -> None:
    assets = pd.read_csv(__import__("pathlib").Path(__file__).resolve().parents[2] / "data" / "synthetic" / "assets.csv")
    segments = pd.read_csv(__import__("pathlib").Path(__file__).resolve().parents[2] / "data" / "synthetic" / "corridor_segments.csv")
    asset_id = str(assets.iloc[0]["asset_id"])
    segment_id = str(segments.iloc[0]["segment_id"])

    rul = client.post("/api/predict/rul", json={"asset_id": asset_id}, headers=auth_headers)
    assert rul.status_code == 200
    assert rul.json()["asset_id"] == asset_id

    anomaly = client.post("/api/predict/anomaly", json={"asset_id": asset_id}, headers=auth_headers)
    assert anomaly.status_code == 200

    forecast = client.get("/api/forecast/load?region=ER-I&horizon=5", headers=auth_headers)
    assert forecast.status_code == 200
    assert forecast.json()["region"] == "ER-I"
    assert len(forecast.json()["forecast"]) == 5

    outage = client.post(
        "/api/predict/outage-cause",
        json={
            "hour_of_day": 14,
            "month": 7,
            "wind_speed": 8.5,
            "rainfall_mm": 12.0,
            "temperature": 34.2,
            "load_pct": 82.5,
            "line_age_years": 11.0,
            "voltage_kv": 400,
        },
        headers=auth_headers,
    )
    assert outage.status_code == 200

    ndvi = client.post(
        "/api/predict/ndvi-risk",
        json={"segment_id": segment_id},
        headers=auth_headers,
    )
    assert ndvi.status_code == 200
    assert "risk_label" in ndvi.json()


def test_ai_endpoints_fallback_cleanly(client, auth_headers: dict[str, str]) -> None:
    insight = client.post(
        "/api/llm/insight",
        json={
            "scope": "asset",
            "context": {"assetId": "AST-001", "healthIndex": 66, "rulDays": 104},
            "prompt": "Summarize maintenance priority.",
        },
        headers=auth_headers,
    )
    assert insight.status_code == 200

    rag = client.post(
        "/api/chat/rag",
        json={"question": "What outage pattern should engineers watch during monsoon?"},
        headers=auth_headers,
    )
    assert rag.status_code == 200
