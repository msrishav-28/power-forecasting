RUL_FEATURES = [
    "oil_temp_7d_mean",
    "oil_temp_30d_mean",
    "h2_ppm",
    "ch4_ppm",
    "co_ppm",
    "load_pct_mean",
    "age_years",
    "days_since_maintenance",
    "health_index_current",
]
OUTAGE_FEATURES = [
    "hour_of_day",
    "month",
    "wind_speed",
    "rainfall_mm",
    "temperature",
    "load_pct",
    "line_age_years",
    "voltage_kv",
]
NDVI_FEATURES = ["ndvi", "ndvi_3m_delta", "ndvi_6m_delta", "ndvi_stddev", "terrain_slope"]
DLL_FEATURES = ["ambient_temp", "wind_speed", "solar_radiation", "line_length_km", "voltage_220", "voltage_400", "voltage_765"]
ANOMALY_FEATURES = ["oil_temp", "winding_temp", "load_pct", "h2_ppm", "co_ppm"]

CORE_FILES = (
    "rul_model.ubj", "outage_classifier.txt", "outage_label_encoder.json",
    "load_forecast_prophet.json", "load_forecast_xgb_residual.ubj",
    "ndvi_risk_classifier.ubj", "ndvi_risk_encoder.json",
    "anomaly_autoencoder.safetensors", "anomaly_autoencoder_meta.json",
)
FULL_FILES = CORE_FILES + ("dll_predictor.ubj", "vegetation_forecasters.json")
