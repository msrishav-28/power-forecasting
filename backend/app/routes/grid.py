from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.rate_limit import rate_limit
from app.schemas.grid import (
    DllPredictionRequest,
    DllPredictionResponse,
    LoadForecastResponse,
    OutageCauseRequest,
    OutageCauseResponse,
)
from app.services.cache_service import build_hash, get_prediction_cache, upsert_prediction_cache
from app.services.model_registry import ModelDisabledError
from app.services.llm_service import default_timestamp


router = APIRouter(tags=["grid"])


@router.get("/forecast/load", response_model=LoadForecastResponse, dependencies=[Depends(rate_limit(30, 60))])
def get_load_forecast(
    request: Request,
    db: Session = Depends(get_db),
    region: Literal["ER-I"] = Query(default="ER-I"),
    horizon: int = Query(default=7, ge=1, le=14),
) -> LoadForecastResponse:
    cache_key = build_hash({"prediction_type": "load_forecast", "region": region, "horizon": horizon})
    cached = get_prediction_cache(db, "load_forecast", cache_key, max_age_minutes=15)
    if cached:
        return LoadForecastResponse(**cached.result)

    registry = request.app.state.model_registry
    result = registry.forecast_load(horizon=horizon)
    result["region"] = region
    result["timestamp"] = default_timestamp()
    upsert_prediction_cache(
        db=db,
        prediction_type="load_forecast",
        cache_key=cache_key,
        subject_id=region,
        result=result,
    )
    return LoadForecastResponse(**result)


@router.post("/predict/outage-cause", response_model=OutageCauseResponse, dependencies=[Depends(rate_limit(30, 60))])
def predict_outage_cause(payload: OutageCauseRequest, request: Request, db: Session = Depends(get_db)) -> OutageCauseResponse:
    cache_key = build_hash({"prediction_type": "outage_cause", **payload.model_dump()})
    cached = get_prediction_cache(db, "outage_cause", cache_key, max_age_minutes=15)
    if cached:
        return OutageCauseResponse(**cached.result)

    registry = request.app.state.model_registry
    result = registry.predict_outage_cause(payload.model_dump())
    result["timestamp"] = default_timestamp()
    upsert_prediction_cache(
        db=db,
        prediction_type="outage_cause",
        cache_key=cache_key,
        subject_id=None,
        result=result,
    )
    return OutageCauseResponse(**result)


@router.post("/predict/dll", response_model=DllPredictionResponse, dependencies=[Depends(rate_limit(30, 60))])
def predict_dll(payload: DllPredictionRequest, request: Request) -> DllPredictionResponse:
    registry = request.app.state.model_registry
    try:
        result = registry.predict_dll(
            ambient_temp=payload.ambient_temp,
            wind_speed=payload.wind_speed,
            solar_radiation=payload.solar_radiation,
            line_length_km=payload.line_length_km,
            voltage_kv=payload.voltage_kv,
        )
    except ModelDisabledError as exc:
        raise HTTPException(
            status_code=503,
            detail="Dynamic Line Loading model is paused under the current core memory profile; baseline values remain visible in snapshots.",
        ) from exc
    result["timestamp"] = default_timestamp()
    return DllPredictionResponse(**result)
