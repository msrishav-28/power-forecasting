from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.rate_limit import rate_limit
from app.schemas.corridors import (
    CorridorNdviForecastResponse,
    NdviRiskRequest,
    NdviRiskResponse,
)
from app.services.cache_service import build_hash, upsert_prediction_cache
from app.services.data_service import get_frames
from app.services.llm_service import default_timestamp
from app.services.model_registry import ModelDisabledError


router = APIRouter(tags=["corridors"])


@router.post("/predict/ndvi-risk", response_model=NdviRiskResponse, dependencies=[Depends(rate_limit(30, 60))])
def predict_ndvi_risk(payload: NdviRiskRequest, request: Request, db: Session = Depends(get_db)) -> NdviRiskResponse:
    registry = request.app.state.model_registry
    request_payload = payload.model_dump(exclude={"segment_id"})

    if payload.segment_id:
        _, _, _, _, corridor_df, ndvi_df = get_frames()
        corridor_match = corridor_df.loc[corridor_df["segment_id"] == payload.segment_id]
        ndvi_match = ndvi_df.loc[ndvi_df["segment_id"] == payload.segment_id]
        if corridor_match.empty or ndvi_match.empty:
            raise HTTPException(status_code=404, detail=f"Unknown segment_id: {payload.segment_id}")

        latest = ndvi_match.sort_values("month").iloc[-1]
        looked_up = {
            "ndvi": float(latest["ndvi"]),
            "ndvi_3m_delta": float(latest["ndvi_3m_delta"]),
            "ndvi_6m_delta": float(latest["ndvi_6m_delta"]),
            "ndvi_stddev": float(latest["ndvi_stddev"]),
            "terrain_slope": float(corridor_match.iloc[0]["terrain_slope"]),
        }
        for feature, value in looked_up.items():
            if request_payload[feature] is None:
                request_payload[feature] = value
    elif any(request_payload[feature] is None for feature in (
        "ndvi",
        "ndvi_3m_delta",
        "ndvi_6m_delta",
        "ndvi_stddev",
        "terrain_slope",
    )):
        raise HTTPException(
            status_code=422,
            detail="Provide segment_id or all five numeric corridor features.",
        )

    result = registry.predict_ndvi_risk(request_payload)
    result["timestamp"] = default_timestamp()
    upsert_prediction_cache(
        db=db,
        prediction_type="ndvi_risk",
        cache_key=build_hash({"prediction_type": "ndvi_risk", **payload.model_dump()}),
        subject_id=payload.segment_id,
        result=result,
    )
    return NdviRiskResponse(**result)


@router.get("/forecast/corridor-ndvi", response_model=CorridorNdviForecastResponse, dependencies=[Depends(rate_limit(30, 60))])
def forecast_corridor_ndvi(
    request: Request,
    segment_id: str = Query(min_length=2, max_length=64),
    horizon: int = Query(default=3, ge=1, le=6),
) -> CorridorNdviForecastResponse:
    registry = request.app.state.model_registry
    try:
        result = registry.forecast_corridor_ndvi(segment_id=segment_id, horizon=horizon)
    except ModelDisabledError as exc:
        raise HTTPException(status_code=503, detail="Corridor NDVI forecast model is paused under the current core memory profile.") from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=f"Unknown segment_id: {segment_id}") from exc
    result["timestamp"] = default_timestamp()
    return CorridorNdviForecastResponse(**result)
