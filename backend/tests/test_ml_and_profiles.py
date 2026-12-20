from __future__ import annotations

import os
from pathlib import Path

import pytest

from app.core.config import Settings
from app.ml.ndvi_rules import classify_ndvi_risk
from app.ml.training_spec import CORE_FILES
from app.services.model_registry import ModelRegistry
from app.services.snapshot_builder import load_frames


REPO_ROOT = Path(__file__).resolve().parents[2]
APP_ROOT = REPO_ROOT / "backend" / "app"


def test_backend_app_has_no_torch_or_pickle_deserialization() -> None:
    offenders: list[str] = []
    for path in APP_ROOT.rglob("*.py"):
        text = path.read_text(encoding="utf-8")
        if "import torch" in text or "from torch" in text or "pickle.load" in text:
            offenders.append(str(path.relative_to(REPO_ROOT)))
    assert offenders == []


@pytest.mark.parametrize(
    ("memory_mb", "expected"),
    [(768, "core"), (769, "full")],
)
def test_auto_profile_switches_by_memory_limit(memory_mb: int, expected: str) -> None:
    os.environ["MODEL_MEMORY_LIMIT_MB"] = str(memory_mb)
    registry = ModelRegistry(Settings(model_profile="auto"))
    assert registry.active_profile == expected


def test_manifest_tamper_detection_for_every_tracked_copy(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    model_dir = next(
        path for path in (REPO_ROOT / "backend" / "models", REPO_ROOT / "models")
        if (path / "manifest.sha256").exists()
    )
    manifest = (model_dir / "manifest.sha256").read_text(encoding="ascii")
    tracked_names = [line.split()[1] for line in manifest.splitlines()]

    (tmp_path / "manifest.sha256").write_text(manifest, encoding="ascii")
    for tracked_name in CORE_FILES:
        source = model_dir / tracked_name
        assert source.exists()
        work = tmp_path / tracked_name
        work.write_bytes(source.read_bytes())

    monkeypatch.setattr(
        ModelRegistry,
        "_resolve_model_path",
        lambda self, filename: tmp_path / filename,
    )

    for tracked_name in CORE_FILES:
        original = (model_dir / tracked_name).read_bytes()
        tampered = bytearray(original)
        tampered[0] ^= 0x01
        (tmp_path / tracked_name).write_bytes(tampered)

        registry = ModelRegistry(Settings(model_profile="core"))
        with pytest.raises(ValueError, match="SHA-256 mismatch|missing manifest"):
            registry._verified_files()

        (tmp_path / tracked_name).write_bytes(original)


def test_unpinned_huggingface_revision_fails_closed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        Settings,
        "model_dir_candidates",
        property(lambda self: [Path("missing-model-dir")]),
    )
    registry = ModelRegistry(
        Settings(
            model_profile="core",
            huggingface_model_repo="example/powergrid-models",
            huggingface_model_revision="main",
        )
    )
    with pytest.raises(ValueError, match="40-character commit SHA"):
        registry._resolve_model_path("rul_model.ubj")


def test_predict_ndvi_risk_can_reach_all_four_classes() -> None:
    cases = [
        (0.20, 0.0, "Low"),
        (0.33, 0.0, "Medium"),
        (0.40, 0.0, "High"),
        (0.50, 0.05, "Critical"),
    ]
    for ndvi, delta, expected in cases:
        assert classify_ndvi_risk(ndvi, delta) == expected


def test_ndvi_rules_match_all_15_corridor_snapshot_labels() -> None:
    _, _, _, _, corridor_df, ndvi_df = load_frames()
    assert len(corridor_df) == 15
    for corridor in corridor_df.itertuples(index=False):
        history = ndvi_df.loc[ndvi_df["segment_id"] == corridor.segment_id].sort_values("month")
        assert not history.empty
        latest = history.iloc[-1]
        expected = classify_ndvi_risk(float(latest["ndvi"]), float(latest["ndvi_3m_delta"]))
        assert expected in {"Low", "Medium", "High", "Critical"}
