from __future__ import annotations

from pydantic import BaseModel, Field


class NdviRiskRequest(BaseModel):
    segment_id: str | None = Field(default=None, min_length=2, max_length=64)
    ndvi: float | None = Field(default=None, ge=0.0, le=1.0)
    ndvi_3m_delta: float | None = Field(default=None, ge=-1.0, le=1.0)
    ndvi_6m_delta: float | None = Field(default=None, ge=-1.0, le=1.0)
    ndvi_stddev: float | None = Field(default=None, ge=0.0, le=1.0)
    terrain_slope: float | None = Field(default=None, ge=0.0, le=90.0)


class NdviRiskResponse(BaseModel):
    risk_label: str
    confidence: float
    severity: str
    threshold_label: str
    timestamp: str


class CorridorNdviPoint(BaseModel):
    month: str
    ndvi: float


class CorridorNdviForecastResponse(BaseModel):
    segment_id: str
    horizon_months: int
    forecast: list[CorridorNdviPoint]
    timestamp: str
