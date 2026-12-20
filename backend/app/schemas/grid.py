from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class LoadForecastResponse(BaseModel):
    region: str
    horizon_days: int
    severity: str
    confidence: float
    forecast: list[dict]
    timestamp: str


class OutageCauseRequest(BaseModel):
    hour_of_day: int = Field(ge=0, le=23)
    month: int = Field(ge=1, le=12)
    wind_speed: float = Field(ge=0.0, le=80.0)
    rainfall_mm: float = Field(ge=0.0, le=1000.0)
    temperature: float = Field(ge=-20.0, le=60.0)
    load_pct: float = Field(ge=0.0, le=200.0)
    line_age_years: float = Field(ge=0.0, le=100.0)
    voltage_kv: Literal[132, 220, 400, 765]


class DllPredictionRequest(BaseModel):
    ambient_temp: float = Field(ge=-20.0, le=60.0)
    wind_speed: float = Field(ge=0.0, le=80.0)
    solar_radiation: float = Field(ge=0.0, le=1500.0)
    line_length_km: float = Field(gt=0.0, le=1500.0)
    voltage_kv: Literal[220, 400, 765]


class DllPredictionResponse(BaseModel):
    dll_utilization_pct: float
    severity: str
    timestamp: str


class OutageCauseResponse(BaseModel):
    predicted_cause: str
    confidence: float
    severity: str
    top_candidates: list[dict]
    timestamp: str
