from __future__ import annotations

import json
import warnings
from pathlib import Path

from app.services.snapshot_builder import build_split_snapshots


REPO_ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT_ROOT = REPO_ROOT / "frontend" / "public" / "snapshots"


def test_split_snapshot_shape_and_zero_pandas4_warnings() -> None:
    try:
        from pandas.errors import Pandas4Warning
    except ImportError:
        Pandas4Warning = Warning

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        payload = build_split_snapshots()

    pandas4 = [item for item in caught if issubclass(item.category, Pandas4Warning)]
    assert pandas4 == []
    assert set(payload) == {"meta", "assets", "grid", "corridors"}
    assert "filters" in payload["meta"]
    assert payload["assets"]["assets"]
    assert payload["grid"]["loadForecast"]
    assert payload["corridors"]["segments"]

    asset = payload["assets"]["assets"][0]
    assert "assetId" in asset
    assert "history" in asset
    corridor = payload["corridors"]["segments"][0]
    assert "geometry" in corridor
    assert "forecast" in corridor


def test_committed_snapshot_contract_matches_canonical_output() -> None:
    canonical = build_split_snapshots()
    for name in ("meta", "assets", "grid", "corridors"):
        committed = json.loads((SNAPSHOT_ROOT / f"{name}.json").read_text(encoding="utf-8"))
        assert set(committed) == set(canonical[name])

        if name == "corridors":
            assert committed["riskSummary"] == canonical[name]["riskSummary"]
