from __future__ import annotations

import json
from datetime import date
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.db.models import AssetRecord, CorridorRiskRecord


REPO_ROOT = Path(__file__).resolve().parents[3]
SNAPSHOT_ROOT = REPO_ROOT / "frontend" / "public" / "snapshots"


def _parse_date(value: str | None) -> date | None:
    if not value:
        return None
    return date.fromisoformat(value[:10])


def _dialect_insert(db: Session, model: type):
    if db.get_bind().dialect.name == "postgresql":
        return postgresql_insert(model)
    return sqlite_insert(model)


def seed_reference_data(db: Session) -> None:
    assets_payload = json.loads((SNAPSHOT_ROOT / "assets.json").read_text(encoding="utf-8"))
    corridors_payload = json.loads((SNAPSHOT_ROOT / "corridors.json").read_text(encoding="utf-8"))

    asset_rows = [
        {
            "asset_id": asset["assetId"],
            "substation": asset["substation"],
            "state": asset["state"],
            "voltage_kv": asset["voltageKv"],
            "capacity_mva": asset["capacityMva"],
            "age_years": asset["ageYears"],
            "manufacturer": asset["manufacturer"],
            "last_maintenance": _parse_date(asset.get("lastMaintenance")),
        }
        for asset in assets_payload["assets"]
    ]
    corridor_rows = [
        {
            "segment_id": segment["segmentId"],
            "current_ndvi": segment["latestNdvi"],
            "risk_label": segment["riskLabel"],
            "ndvi_3m_delta": segment["delta3m"],
            "last_updated": _parse_date(segment.get("lastInspection")),
        }
        for segment in corridors_payload["segments"]
    ]

    asset_statement = _dialect_insert(db, AssetRecord).values(asset_rows)
    asset_inserted = asset_statement.excluded
    asset_statement = asset_statement.on_conflict_do_update(
        index_elements=[AssetRecord.asset_id],
        set_={
            "substation": asset_inserted.substation,
            "state": asset_inserted.state,
            "voltage_kv": asset_inserted.voltage_kv,
            "capacity_mva": asset_inserted.capacity_mva,
            "age_years": asset_inserted.age_years,
            "manufacturer": asset_inserted.manufacturer,
            "last_maintenance": asset_inserted.last_maintenance,
        },
    )
    db.execute(asset_statement)

    corridor_statement = _dialect_insert(db, CorridorRiskRecord).values(corridor_rows)
    corridor_inserted = corridor_statement.excluded
    corridor_statement = corridor_statement.on_conflict_do_update(
        index_elements=[CorridorRiskRecord.segment_id],
        set_={
            "current_ndvi": corridor_inserted.current_ndvi,
            "risk_label": corridor_inserted.risk_label,
            "ndvi_3m_delta": corridor_inserted.ndvi_3m_delta,
            "last_updated": corridor_inserted.last_updated,
        },
    )
    db.execute(corridor_statement)

    db.commit()


if __name__ == "__main__":
    from app.db.session import DATABASE_URL, SessionLocal, init_db

    if DATABASE_URL.startswith("sqlite"):
        init_db()
    with SessionLocal() as session:
        seed_reference_data(session)
