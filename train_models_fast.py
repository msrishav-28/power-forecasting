"""Train the complete safe artifact set, sampling RUL windows in fast mode."""
import hashlib
import json
import os
import shutil
import tempfile
import uuid
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
from prophet import Prophet
from prophet.serialize import model_to_json
from safetensors.numpy import save_file
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from xgboost import XGBRegressor, XGBClassifier

from backend.app.ml.ndvi_rules import classify_ndvi_risk
from backend.app.ml.training_spec import (
    ANOMALY_FEATURES, DLL_FEATURES, FULL_FILES, NDVI_FEATURES, OUTAGE_FEATURES, RUL_FEATURES,
)
from backend.app.services.autoencoder_inference import forward

ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "models"
DATA = ROOT / "data/synthetic"


def fit_prophet(model, frame):
    """Use inherited Windows permissions if CmdStan's private temp ACL blocks writes."""
    if os.name == "nt":
        from cmdstanpy.utils import filesystem

        original = filesystem._TMPDIR
        try:
            with tempfile.NamedTemporaryFile(dir=original):
                pass
        except PermissionError:
            # CmdStan exposes output_dir but no equivalent option for input JSON.
            scratch = Path(tempfile.gettempdir()) / f"prophet-{uuid.uuid4().hex}"
            scratch.mkdir()
            try:
                filesystem._TMPDIR = str(scratch)
                return model.fit(frame, seed=42, output_dir=str(scratch))
            finally:
                filesystem._TMPDIR = original
                shutil.rmtree(scratch)
    return model.fit(frame, seed=42)


def train_autoencoder(samples):
    rng = np.random.default_rng(42)
    mean = samples.mean(axis=0)
    std = samples.std(axis=0) + 1e-8
    x = (samples - mean) / std
    weights = {}
    widths = (5, 16, 8, 16, 5)
    for i, (n, m) in enumerate(zip(widths, widths[1:])):
        weights[f"w{i}"] = rng.normal(0, np.sqrt(2 / n), (n, m))
        weights[f"b{i}"] = np.zeros(m)

    first = {k: np.zeros_like(v) for k, v in weights.items()}
    second = {k: np.zeros_like(v) for k, v in weights.items()}
    for step in range(1, 101):
        layers = forward(x, weights)
        grad = 2 * (layers[-1] - x) / x.size
        gradients = {}
        for i in reversed(range(4)):
            if i < 3:
                grad *= layers[i + 1] > 0
            gradients[f"w{i}"] = layers[i].T @ grad
            gradients[f"b{i}"] = grad.sum(axis=0)
            grad = grad @ weights[f"w{i}"].T

        # Bias-corrected Adam updates.
        for key, g in gradients.items():
            first[key] = 0.9 * first[key] + 0.1 * g
            second[key] = 0.999 * second[key] + 0.001 * g**2
            m_hat = first[key] / (1 - 0.9**step)
            v_hat = second[key] / (1 - 0.999**step)
            weights[key] -= 0.01 * m_hat / (np.sqrt(v_hat) + 1e-8)

    mse = np.mean((forward(x, weights)[-1] - x) ** 2, axis=1)
    threshold = float(np.quantile(mse, 0.95))
    save_file(weights, str(MODELS / "anomaly_autoencoder.safetensors"))
    (MODELS / "anomaly_autoencoder_meta.json").write_text(json.dumps({
        "mean": mean.tolist(), "std": std.tolist(),
        "feature_names": ANOMALY_FEATURES, "threshold": threshold,
    }))
    print(f"   Threshold: {threshold:.6f}")


def create_rul_training_data(sensor_df, assets_df, fast):
    training_rows = []
    for asset_id in sensor_df['asset_id'].unique()[:20 if fast else None]:
        asset_data = sensor_df[sensor_df['asset_id'] == asset_id].sort_values('timestamp')
        asset_info = assets_df[assets_df['asset_id'] == asset_id].iloc[0]
        for i in range(168, len(asset_data) - 720, 336 if fast else 168):
            window = asset_data.iloc[i-168:i]
            future = asset_data.iloc[i:i+720]
            if len(future) == 0: continue
            current_health = window['health_index'].mean()
            future_health = future['health_index'].min()
            if future_health < 50:
                rul = future[future['health_index'] < 50]['timestamp'].min()
                rul_days = (rul - window['timestamp'].iloc[-1]).days if pd.notna(rul) else 180
            else:
                rul_days = 180
            training_rows.append({
                'asset_id': asset_id,
                'oil_temp_7d_mean': window['oil_temp'].mean(),
                'oil_temp_30d_mean': asset_data.iloc[max(0,i-720):i]['oil_temp'].mean(),
                'h2_ppm': window['h2_ppm'].iloc[-1],
                'ch4_ppm': window['ch4_ppm'].iloc[-1],
                'co_ppm': window['co_ppm'].iloc[-1],
                'load_pct_mean': window['load_pct'].mean(),
                'age_years': asset_info['age_years'],
                'days_since_maintenance': (window['timestamp'].iloc[-1] - pd.to_datetime(asset_info['last_maintenance'])).days,
                'health_index_current': current_health,
                'rul_days': max(0, min(rul_days, 365))
            })
    return pd.DataFrame(training_rows)

def train(fast=True):
    MODELS.mkdir(exist_ok=True)
    rng = np.random.default_rng(42)
    # Load data
    print("\nLoading data...")
    assets_df = pd.read_csv(DATA / "assets.csv")
    sensor_df = pd.read_parquet(DATA / "sensor_readings.parquet")
    posoco_df = pd.read_parquet(DATA / "posoco_grid_data.parquet")
    outage_df = pd.read_csv(DATA / "outage_logs.csv")
    corridor_df = pd.read_csv(DATA / "corridor_segments.csv")
    ndvi_df = pd.read_csv(DATA / "ndvi_timeseries.csv")

    sensor_df["timestamp"] = pd.to_datetime(sensor_df["timestamp"])
    posoco_df["timestamp"] = pd.to_datetime(posoco_df["timestamp"])

    # ============================================
    # MODEL 1: RUL Predictor (XGBoost)
    # ============================================
    print("\n[1/7] Training RUL Predictor...")

    rul_train_df = create_rul_training_data(sensor_df, assets_df, fast)
    X_rul = rul_train_df[RUL_FEATURES]
    y_rul = rul_train_df['rul_days']
    X_train_rul, X_test_rul, y_train_rul, y_test_rul = train_test_split(X_rul, y_rul, test_size=0.2, random_state=42)

    rul_model = XGBRegressor(n_estimators=100, max_depth=5, learning_rate=0.05, random_state=42)
    rul_model.fit(X_train_rul, y_train_rul)
    rul_mae = mean_absolute_error(y_test_rul, rul_model.predict(X_test_rul))
    print(f"   RUL MAE: {rul_mae:.1f} days")

    rul_model.save_model(MODELS / "rul_model.ubj")

    # ============================================
    # MODEL 2: Lightweight Anomaly Detector
    # ============================================
    print("\n[2/7] Training Lightweight Anomaly Detector...")

    sample = sensor_df.sample(n=min(10000, len(sensor_df)), random_state=42)
    train_autoencoder(sample[ANOMALY_FEATURES].to_numpy(dtype=float))

    # ============================================
    # MODEL 3: Load Forecasting
    # ============================================
    print("\n[3/7] Training Load Forecaster...")

    daily_load = posoco_df.groupby(posoco_df['timestamp'].dt.date).agg({
        'demand_mw': 'mean',
        'temperature': 'mean',
        'solar_radiation': 'mean',
        'wind_speed': 'mean'
    }).reset_index()
    daily_load.columns = ['ds', 'y', 'temperature', 'solar_radiation', 'wind_speed']
    daily_load['ds'] = pd.to_datetime(daily_load['ds'])

    prophet_model = Prophet(uncertainty_samples=0, daily_seasonality=False, weekly_seasonality=True, yearly_seasonality=True, changepoint_prior_scale=0.05)
    prophet_model.add_regressor('temperature')
    prophet_model = fit_prophet(prophet_model, daily_load)

    prophet_forecast = prophet_model.predict(daily_load)
    residuals = daily_load['y'] - prophet_forecast['yhat']

    X_residual = daily_load[['temperature', 'solar_radiation', 'wind_speed']].values
    xgb_residual = XGBRegressor(n_estimators=50, max_depth=4, learning_rate=0.05, random_state=42)
    xgb_residual.fit(X_residual[:-30], residuals[:-30])

    (MODELS / "load_forecast_prophet.json").write_text(model_to_json(prophet_model))
    xgb_residual.save_model(MODELS / "load_forecast_xgb_residual.ubj")
    print("   Models saved")

    # ============================================
    # MODEL 4: Outage Classifier
    # ============================================
    print("\n[4/7] Training Outage Classifier...")

    X_outage = outage_df[OUTAGE_FEATURES]
    y_outage = outage_df['root_cause']

    le = LabelEncoder()
    y_outage_encoded = le.fit_transform(y_outage)

    X_train_out, X_test_out, y_train_out, y_test_out = train_test_split(X_outage, y_outage_encoded, test_size=0.2, random_state=42, stratify=y_outage_encoded)

    outage_model = lgb.LGBMClassifier(n_estimators=100, max_depth=6, learning_rate=0.05, class_weight='balanced', random_state=42, verbose=-1)
    outage_model.fit(X_train_out, y_train_out)

    accuracy = accuracy_score(y_test_out, outage_model.predict(X_test_out))
    print(f"   Accuracy: {accuracy:.3f}")

    outage_model.booster_.save_model(str(MODELS / "outage_classifier.txt"))
    (MODELS / "outage_label_encoder.json").write_text(json.dumps({"classes": le.classes_.tolist()}))

    # ============================================
    # MODEL 5: DLL Predictor
    # ============================================
    print("\n[5/7] Training DLL Predictor...")

    n_samples = 2000
    dll_training_data = []
    for _ in range(n_samples):
        ambient_temp = rng.uniform(20, 50)
        wind_speed = rng.uniform(0, 15)
        solar_rad = rng.uniform(0, 1000)
        line_length = rng.uniform(50, 300)
        voltage = rng.choice([220, 400, 765])
        temp_derate = 1 - 0.004 * (ambient_temp - 25)
        wind_cooling = 0.01 * wind_speed
        solar_heating = -0.002 * solar_rad / 100
        ampacity_factor = temp_derate + wind_cooling + solar_heating
        ampacity_factor = np.clip(ampacity_factor, 0.5, 1.3)
        base_rating = {220: 400, 400: 1000, 765: 2200}[voltage]
        actual_rating = base_rating * ampacity_factor
        current_load = actual_rating * rng.uniform(0.6, 0.95)
        dll_utilization = (current_load / actual_rating) * 100
        dll_training_data.append({
            'ambient_temp': ambient_temp,
            'wind_speed': wind_speed,
            'solar_radiation': solar_rad,
            'line_length_km': line_length,
            'voltage_220': 1 if voltage == 220 else 0,
            'voltage_400': 1 if voltage == 400 else 0,
            'voltage_765': 1 if voltage == 765 else 0,
            'dll_utilization': dll_utilization
        })

    dll_df = pd.DataFrame(dll_training_data)
    X_dll = dll_df[DLL_FEATURES]
    y_dll = dll_df['dll_utilization']
    X_train_dll, X_test_dll, y_train_dll, y_test_dll = train_test_split(X_dll, y_dll, test_size=0.2, random_state=42)

    dll_model = XGBRegressor(n_estimators=100, max_depth=5, learning_rate=0.05, random_state=42)
    dll_model.fit(X_train_dll, y_train_dll)

    dll_model.save_model(MODELS / "dll_predictor.ubj")
    print(f"   DLL MAE: {mean_absolute_error(y_test_dll, dll_model.predict(X_test_dll)):.3f} pp")

    # ============================================
    # MODEL 6: NDVI Risk Classifier
    # ============================================
    print("\n[6/7] Training NDVI Risk Classifier...")

    ndvi_df['month'] = pd.to_datetime(ndvi_df['month'])
    panel = ndvi_df.merge(corridor_df[["segment_id", "terrain_slope"]], on="segment_id",
                          how="left", validate="many_to_one")
    if panel.terrain_slope.isna().any():
        raise ValueError("Missing corridor slope")
    X_ndvi = panel[NDVI_FEATURES]
    y_ndvi = pd.Series([classify_ndvi_risk(row.ndvi, row.ndvi_3m_delta) for row in panel.itertuples()])
    print(f"   {len(panel)} rows: {y_ndvi.value_counts().to_dict()}")
    if y_ndvi.nunique() != 4:
        raise ValueError("Expected all four NDVI classes")

    le_ndvi = LabelEncoder()
    y_ndvi_encoded = le_ndvi.fit_transform(y_ndvi)

    X_train_ndvi, X_test_ndvi, y_train_ndvi, y_test_ndvi = train_test_split(X_ndvi, y_ndvi_encoded, test_size=0.2, random_state=42, stratify=y_ndvi_encoded)

    ndvi_risk_model = XGBClassifier(n_estimators=100, max_depth=5, learning_rate=0.05, random_state=42)
    ndvi_risk_model.fit(X_train_ndvi, y_train_ndvi)

    pred = ndvi_risk_model.predict(X_test_ndvi)
    print(f"   Holdout macro-F1: {f1_score(y_test_ndvi, pred, average='macro'):.3f}")
    ndvi_risk_model.fit(X_ndvi, y_ndvi_encoded)
    ndvi_risk_model.save_model(MODELS / "ndvi_risk_classifier.ubj")
    (MODELS / "ndvi_risk_encoder.json").write_text(json.dumps({"classes": le_ndvi.classes_.tolist()}))

    # ============================================
    # MODEL 7: Vegetation Forecasters
    # ============================================
    print("\n[7/7] Training Vegetation Forecasters...")

    vegetation_forecasters = {}
    segments = ndvi_df['segment_id'].unique()

    for segment in segments:
        segment_data = ndvi_df[ndvi_df['segment_id'] == segment][['month', 'ndvi']].rename(columns={'month': 'ds', 'ndvi': 'y'})
        segment_data['ds'] = pd.to_datetime(segment_data['ds'])
        if len(segment_data) >= 12:
            m = Prophet(uncertainty_samples=0, yearly_seasonality='auto', weekly_seasonality=False, daily_seasonality=False, changepoint_prior_scale=0.1)
            m = fit_prophet(m, segment_data)
            vegetation_forecasters[segment] = model_to_json(m)

    if set(vegetation_forecasters) != set(corridor_df.segment_id):
        raise ValueError("Incomplete corridor forecasts")
    (MODELS / "vegetation_forecasters.json").write_text(json.dumps(vegetation_forecasters))
    print(f"   {len(vegetation_forecasters)} forecasters saved")

    manifest = "".join(
        f"{hashlib.sha256((MODELS / name).read_bytes()).hexdigest()}  {name}\n"
        for name in sorted(FULL_FILES)
    )
    (MODELS / "manifest.sha256").write_text(manifest, encoding="ascii")
    print(f"Saved {len(FULL_FILES)} verified-format artifacts and manifest.sha256")


if __name__ == "__main__":
    train()
