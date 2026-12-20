from __future__ import annotations

import hashlib
import json
import os
import re
from pathlib import Path
from typing import Any

import lightgbm as lgb
import numpy as np
import pandas as pd
from huggingface_hub import hf_hub_download
from prophet.serialize import model_from_json
from xgboost import XGBClassifier, XGBRegressor

from app.core.config import Settings, get_settings
from app.ml.ndvi_rules import classify_ndvi_risk
from app.ml.training_spec import (
    CORE_FILES, DLL_FEATURES, FULL_FILES, NDVI_FEATURES, OUTAGE_FEATURES, RUL_FEATURES,
)
from app.services.autoencoder_inference import LoadedAnomalyModel
from app.services.data_service import get_frames
from app.services.snapshot_builder import calculate_rul_features, compute_health_index


class ModelDisabledError(RuntimeError):
    pass


def memory_limit() -> tuple[int | None, str]:
    override = os.getenv("MODEL_MEMORY_LIMIT_MB")
    if override:
        limit = int(override)
        if limit <= 0:
            raise ValueError("MODEL_MEMORY_LIMIT_MB must be positive")
        return limit, "MODEL_MEMORY_LIMIT_MB"

    for path in ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"):
        try:
            size = int(Path(path).read_text().strip())
            if 0 < size < 2**60:  # Ignore v1's unlimited sentinel.
                return size // 2**20, path
        except (OSError, ValueError):
            continue
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemAvailable:"):
                return int(line.split()[1]) // 1024, "/proc/meminfo"
    except OSError:
        pass
    if os.name == "nt":
        import ctypes

        class MemoryStatus(ctypes.Structure):
            _fields_ = [("length", ctypes.c_uint32), ("load", ctypes.c_uint32),
                        ("total", ctypes.c_uint64), ("available", ctypes.c_uint64),
                        ("remaining", ctypes.c_uint64 * 5)]

        status = MemoryStatus()
        status.length = ctypes.sizeof(status)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
            return status.available // 2**20, "GlobalMemoryStatusEx"
    return None, "unknown"


class ModelRegistry:
    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self.requested_profile = (
            getattr(self.settings, "model_profile", None) or os.getenv("MODEL_PROFILE", "auto")
        ).strip().lower()
        if self.requested_profile not in {"auto", "core", "full"}:
            raise ValueError("MODEL_PROFILE must be auto, core or full")
        self.memory_limit_mb, self.detection_source = memory_limit()
        self.active_profile = self.requested_profile
        if self.active_profile == "auto":
            self.active_profile = "full" if (self.memory_limit_mb or 0) > 768 else "core"
        self.rul_model: Any | None = None
        self.outage_model: Any | None = None
        self.outage_label_encoder: Any | None = None
        self.dll_model: Any | None = None
        self.ndvi_risk_model: Any | None = None
        self.ndvi_risk_encoder: Any | None = None
        self.prophet_model: Any | None = None
        self.load_residual_model: Any | None = None
        self.vegetation_forecasters: dict[str, Any] = {}
        self.anomaly_model: LoadedAnomalyModel | None = None
        self.loaded_artifacts: list[str] = []

    def _resolve_model_path(self, filename: str) -> Path:
        for candidate_dir in self.settings.model_dir_candidates:
            candidate = candidate_dir / filename
            if candidate.exists():
                return candidate

        repo = getattr(self.settings, "huggingface_model_repo", None)
        if repo:
            revision = getattr(self.settings, "huggingface_model_revision", None) or os.getenv(
                "HUGGINGFACE_MODEL_REVISION", ""
            )
            if not re.fullmatch(r"[0-9a-fA-F]{40}", revision):
                raise ValueError("HUGGINGFACE_MODEL_REVISION must be a full 40-character commit SHA")
            return Path(hf_hub_download(repo_id=repo, filename=filename, revision=revision))
        raise FileNotFoundError(f"Unable to resolve model artifact: {filename}")

    def _verified_files(self) -> dict[str, bytes]:
        manifest = self._resolve_model_path("manifest.sha256").read_text(encoding="ascii")
        expected = {}
        for line in manifest.splitlines():
            digest, name = line.split()
            if not re.fullmatch("[0-9a-f]{64}", digest) or name in expected:
                raise ValueError("Invalid SHA-256 manifest")
            expected[name] = digest
        files = {}
        for name in CORE_FILES if self.active_profile == "core" else FULL_FILES:
            data = self._resolve_model_path(name).read_bytes()
            if hashlib.sha256(data).hexdigest() != expected.get(name):
                raise ValueError(f"SHA-256 mismatch or missing manifest entry: {name}")
            files[name] = data
        return files

    def load_all(self) -> None:
        files = self._verified_files()

        def xgb(name, model_type=XGBRegressor):
            model = model_type()
            model.load_model(bytearray(files[name]))
            return model

        self.rul_model = xgb("rul_model.ubj")
        # Parse the verified buffer without reopening a potentially replaced file.
        self.outage_model = lgb.Booster(model_str=files["outage_classifier.txt"].decode())
        self.outage_label_encoder = json.loads(files["outage_label_encoder.json"])["classes"]
        self.ndvi_risk_model = xgb("ndvi_risk_classifier.ubj", XGBClassifier)
        self.ndvi_risk_encoder = json.loads(files["ndvi_risk_encoder.json"])["classes"]
        self.prophet_model = model_from_json(files["load_forecast_prophet.json"].decode())
        self.load_residual_model = xgb("load_forecast_xgb_residual.ubj")
        self.anomaly_model = LoadedAnomalyModel.from_bytes(
            files["anomaly_autoencoder.safetensors"], json.loads(files["anomaly_autoencoder_meta.json"])
        )
        if self.active_profile == "full":
            self.dll_model = xgb("dll_predictor.ubj")
            self.vegetation_forecasters = {
                key: model_from_json(value)
                for key, value in json.loads(files["vegetation_forecasters.json"]).items()
            }
        self.loaded_artifacts = list(files)

    def get_capabilities(self) -> dict[str, Any]:
        prefix = getattr(self.settings, "api_prefix", "/api")
        disabled = "Model disabled in core profile"
        if self.requested_profile == "auto":
            detail = "memory unknown" if self.memory_limit_mb is None else f"{self.memory_limit_mb} MB <= 768 MB"
            disabled += f" (auto: {detail})"

        def status(loaded, endpoint=None, tier="core"):
            paused = tier == "full" and self.active_profile == "core"
            return {"loaded": loaded, "tier": tier,
                    "reason": None if loaded else disabled if paused else "Not loaded",
                    "endpoint": prefix + endpoint if endpoint else None}

        baseline = self.prophet_model is not None
        residual = self.load_residual_model is not None
        return {
            "active_profile": self.active_profile, "requested_profile": self.requested_profile,
            "memory_limit_mb": self.memory_limit_mb, "detection_source": self.detection_source,
            "models": {
                "rul": status(self.rul_model is not None, "/predict/rul"),
                "anomaly": status(self.anomaly_model is not None, "/predict/anomaly"),
                "outage": status(self.outage_model is not None, "/predict/outage-cause"),
                "ndvi_risk": status(self.ndvi_risk_model is not None, "/predict/ndvi-risk"),
                "load_prophet": status(baseline, "/forecast/load"),
                "load_residual": status(residual, "/forecast/load"),
                "load_forecast": status(baseline and residual, "/forecast/load"),
                "dll": status(self.dll_model is not None, "/predict/dll", tier="full"),
                "vegetation_forecast": status(bool(self.vegetation_forecasters), "/forecast/corridor-ndvi", tier="full"),
            },
        }

    def predict_rul_for_asset(self, asset_id: str) -> dict[str, Any]:
        assets_df, sensor_df, _, _, _, _ = get_frames()
        asset_row = assets_df.loc[assets_df["asset_id"] == asset_id].iloc[0]
        asset_history = sensor_df.loc[sensor_df["asset_id"] == asset_id].sort_values("timestamp")
        features = calculate_rul_features(asset_row, asset_history)
        payload = pd.DataFrame([[features[column] for column in RUL_FEATURES]], columns=RUL_FEATURES)
        predicted = float(self.rul_model.predict(payload)[0])
        latest = asset_history.iloc[-1]
        health = compute_health_index(latest)
        severity = "critical" if predicted < 90 else "warning" if predicted < 180 else "stable"
        confidence = float(np.clip(0.94 - abs(predicted - 180.0) / 500.0, 0.52, 0.93))
        return {
            "asset_id": asset_id,
            "rul_days": round(predicted, 1),
            "health_index": round(health, 1),
            "severity": severity,
            "confidence": round(confidence, 2),
            "features": {key: round(float(value), 3) for key, value in features.items()},
        }

    def predict_anomaly_for_asset(self, asset_id: str) -> dict[str, Any]:
        _, sensor_df, _, _, _, _ = get_frames()
        asset_history = sensor_df.loc[sensor_df["asset_id"] == asset_id].sort_values("timestamp")
        if asset_history.empty:
            raise IndexError(f"Asset not found: {asset_id}")
        recent = asset_history.tail(72)[self.anomaly_model.feature_names].values
        normalized = (recent - self.anomaly_model.mean) / self.anomaly_model.std
        mse = self.anomaly_model.errors(normalized)

        score = float(np.max(mse))
        driver_values = pd.Series(np.abs(normalized[-1]), index=self.anomaly_model.feature_names).sort_values(ascending=False)
        drivers = [
            {"feature": feature.replace("_", " ").title(), "score": round(float(value), 3)}
            for feature, value in driver_values.head(4).items()
        ]
        severity = "critical" if score > self.anomaly_model.threshold * 1.35 else "warning" if score > self.anomaly_model.threshold else "stable"
        confidence = float(np.clip(score / max(self.anomaly_model.threshold * 2.0, 1e-6), 0.55, 0.96))
        return {
            "asset_id": asset_id,
            "score": round(score, 4),
            "threshold": round(self.anomaly_model.threshold, 4),
            "is_detected": score >= self.anomaly_model.threshold,
            "severity": severity,
            "confidence": round(confidence, 2),
            "drivers": drivers,
        }

    def forecast_load(self, horizon: int = 7) -> dict[str, Any]:
        _, _, posoco_df, _, _, _ = get_frames()
        daily = (
            posoco_df.assign(day=pd.to_datetime(posoco_df["timestamp"]).dt.floor("D"))
            .groupby("day", as_index=False)
            .agg(
                y=("demand_mw", "mean"),
                temperature=("temperature", "mean"),
                solar_radiation=("solar_radiation", "mean"),
                wind_speed=("wind_speed", "mean"),
            )
            .rename(columns={"day": "ds"})
        )
        future = self.prophet_model.make_future_dataframe(periods=horizon, freq="D")
        recent_weather = daily.tail(21)
        weekday_weather = recent_weather.assign(weekday=recent_weather["ds"].dt.day_of_week).groupby("weekday").agg(
            temperature=("temperature", "mean"),
            solar_radiation=("solar_radiation", "mean"),
            wind_speed=("wind_speed", "mean"),
        )
        future["weekday"] = future["ds"].dt.day_of_week
        future = future.merge(weekday_weather, left_on="weekday", right_index=True, how="left")
        fallback_weather = recent_weather[["temperature", "solar_radiation", "wind_speed"]].mean()
        for column in ["temperature", "solar_radiation", "wind_speed"]:
            future[column] = future[column].fillna(float(fallback_weather[column]))

        prophet_forecast = self.prophet_model.predict(future[["ds", "temperature"]])
        residual_features = future[["temperature", "solar_radiation", "wind_speed"]].values
        residual_adjustment = self.load_residual_model.predict(residual_features)

        rows = []
        for index in range(len(future) - horizon, len(future)):
            baseline = float(prophet_forecast.iloc[index]["yhat"])
            adjusted = baseline + float(residual_adjustment[index])
            band = max(220.0, adjusted * 0.05)
            rows.append(
                {
                    "date": pd.Timestamp(future.iloc[index]["ds"]).date().isoformat(),
                    "forecastMw": round(adjusted, 1),
                    "lowerMw": round(adjusted - band, 1),
                    "upperMw": round(adjusted + band, 1),
                }
            )

        return {
            "region": "ER-I",
            "horizon_days": horizon,
            "severity": "watch" if max(item["forecastMw"] for item in rows) > 9100 else "stable",
            "confidence": 0.79,
            "forecast": rows,
        }

    def predict_outage_cause(self, payload: dict[str, float]) -> dict[str, Any]:
        frame = pd.DataFrame([[payload[column] for column in OUTAGE_FEATURES]], columns=OUTAGE_FEATURES)
        probabilities = self.outage_model.predict(frame)[0]
        best_index = int(np.argmax(probabilities))
        label = str(self.outage_label_encoder[best_index])
        confidence = float(probabilities[best_index])
        severity = "critical" if label in {"Equipment Failure", "Lightning"} else "warning" if confidence > 0.7 else "watch"
        ranked = sorted(
            [
                {
                    "label": str(label_name),
                    "probability": round(float(probability), 3),
                }
                for label_name, probability in zip(self.outage_label_encoder, probabilities, strict=False)
            ],
            key=lambda item: item["probability"],
            reverse=True,
        )
        return {
            "predicted_cause": label,
            "confidence": round(confidence, 2),
            "severity": severity,
            "top_candidates": ranked[:3],
        }

    def predict_ndvi_risk(self, payload: dict[str, float]) -> dict[str, Any]:
        frame = pd.DataFrame([[payload[column] for column in NDVI_FEATURES]], columns=NDVI_FEATURES)
        encoded = int(self.ndvi_risk_model.predict(frame)[0])
        probabilities = self.ndvi_risk_model.predict_proba(frame)[0]
        label = str(self.ndvi_risk_encoder[encoded])
        confidence = float(np.max(probabilities))
        severity = "critical" if label == "Critical" else "warning" if label in {"High", "Medium"} else "stable"
        return {
            "risk_label": label,
            "confidence": round(confidence, 2),
            "severity": severity,
            "threshold_label": classify_ndvi_risk(payload["ndvi"], payload["ndvi_3m_delta"]),
        }

    def predict_dll(self, ambient_temp: float, wind_speed: float, solar_radiation: float, line_length_km: float, voltage_kv: int) -> dict[str, Any]:
        if self.dll_model is None:
            raise ModelDisabledError("Model disabled in core profile")
        payload = {
            "ambient_temp": ambient_temp,
            "wind_speed": wind_speed,
            "solar_radiation": solar_radiation,
            "line_length_km": line_length_km,
            "voltage_220": 1 if voltage_kv == 220 else 0,
            "voltage_400": 1 if voltage_kv == 400 else 0,
            "voltage_765": 1 if voltage_kv == 765 else 0,
        }
        frame = pd.DataFrame([[payload[column] for column in DLL_FEATURES]], columns=DLL_FEATURES)
        utilization = float(self.dll_model.predict(frame)[0])
        return {
            "dll_utilization_pct": round(utilization, 1),
            "severity": "critical" if utilization >= 90 else "warning" if utilization >= 80 else "stable",
        }

    def forecast_corridor_ndvi(self, segment_id: str, horizon: int = 3) -> dict[str, Any]:
        if self.active_profile == "core":
            raise ModelDisabledError("Model disabled in core profile")
        if horizon < 1:
            raise ValueError("horizon must be positive")
        model = self.vegetation_forecasters[segment_id]
        future = model.make_future_dataframe(periods=horizon, freq="MS", include_history=False)
        forecast = model.predict(future)
        return {
            "segment_id": segment_id,
            "horizon_months": horizon,
            "forecast": [
                {"month": row.ds.date().isoformat(), "ndvi": round(float(row.yhat), 4)}
                for row in forecast.itertuples()
            ],
        }
