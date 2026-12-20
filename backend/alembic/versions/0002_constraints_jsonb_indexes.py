"""Add PostgreSQL constraints, JSONB columns, and full-text indexes

Revision ID: 0002
Revises: 0001
"""

from typing import Sequence, Union
import re

from alembic import op
import sqlalchemy as sa


revision: str = "0002"
down_revision: Union[str, Sequence[str], None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_constraint(table: str, name: str, expression: str) -> None:
    op.execute(
        f"ALTER TABLE {table} ADD CONSTRAINT {name} "
        f"CHECK ({expression}) NOT VALID"
    )
    op.execute(f"ALTER TABLE {table} VALIDATE CONSTRAINT {name}")


def upgrade() -> None:
    bind = op.get_bind()
    dialect_name = bind.dialect.name

    if dialect_name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '2s'")
        op.execute("SET LOCAL statement_timeout = '30s'")

        op.execute(
            "ALTER TABLE predictions "
            "ALTER COLUMN result TYPE jsonb USING result::jsonb"
        )
        op.execute(
            "ALTER TABLE documents "
            "ALTER COLUMN metadata_json TYPE jsonb USING metadata_json::jsonb"
        )

        _add_constraint("assets", "chk_assets_voltage_pos", "voltage_kv > 0")
        _add_constraint("assets", "chk_assets_capacity_pos", "capacity_mva > 0")
        _add_constraint("assets", "chk_assets_age_nonneg", "age_years >= 0")
        _add_constraint(
            "corridor_risks",
            "chk_corridors_ndvi_range",
            "current_ndvi >= 0.0 AND current_ndvi <= 1.0",
        )
        _add_constraint(
            "corridor_risks",
            "chk_corridors_risk_label",
            "risk_label IN ('Low','Medium','High','Critical')",
        )
        _add_constraint(
            "documents",
            "chk_documents_chunk_nonneg",
            "chunk_index >= 0",
        )
        _add_constraint(
            "documents",
            "chk_documents_page_pos",
            "page_number IS NULL OR page_number >= 1",
        )
        _add_constraint(
            "llm_insights",
            "chk_llm_insights_scope",
            "scope IN ('asset','grid','corridor')",
        )
        _add_constraint(
            "llm_insights",
            "chk_llm_insights_expiry",
            "expires_at > created_at",
        )

        op.execute(
            r"UPDATE documents SET source_path = regexp_replace(source_path, '^.*[/\\]', '') "
            r"WHERE source_path IS NOT NULL"
        )

        context = op.get_context()
        with context.autocommit_block():
            op.execute(
                "CREATE INDEX CONCURRENTLY IF NOT EXISTS "
                "idx_predictions_type_subject_computed "
                "ON predictions (prediction_type, subject_id, computed_at DESC)"
            )
            op.execute(
                "CREATE INDEX CONCURRENTLY IF NOT EXISTS "
                "idx_documents_content_fts "
                "ON documents USING GIN (to_tsvector('english', content))"
            )
        return

    document_paths = bind.execute(
        sa.text("SELECT id, source_path FROM documents WHERE source_path IS NOT NULL")
    ).all()
    for document_id, source_path in document_paths:
        cleaned_path = re.sub(r"^.*[/\\]", "", source_path)
        bind.execute(
            sa.text("UPDATE documents SET source_path = :source_path WHERE id = :document_id"),
            {"source_path": cleaned_path, "document_id": document_id},
        )
    op.create_index(
        "idx_predictions_type_subject_computed",
        "predictions",
        ["prediction_type", "subject_id", sa.text("computed_at DESC")],
        unique=False,
        if_not_exists=True,
    )


def downgrade() -> None:
    bind = op.get_bind()
    dialect_name = bind.dialect.name

    if dialect_name == "postgresql":
        context = op.get_context()
        with context.autocommit_block():
            op.execute("DROP INDEX CONCURRENTLY IF EXISTS idx_predictions_type_subject_computed")
            op.execute("DROP INDEX CONCURRENTLY IF EXISTS idx_documents_content_fts")

        constraint_names = [
            "chk_assets_voltage_pos",
            "chk_assets_capacity_pos",
            "chk_assets_age_nonneg",
            "chk_corridors_ndvi_range",
            "chk_corridors_risk_label",
            "chk_documents_chunk_nonneg",
            "chk_documents_page_pos",
            "chk_llm_insights_scope",
            "chk_llm_insights_expiry",
        ]
        table_names = [
            "assets",
            "assets",
            "assets",
            "corridor_risks",
            "corridor_risks",
            "documents",
            "documents",
            "llm_insights",
            "llm_insights",
        ]
        for table, name in zip(table_names, constraint_names):
            op.execute(f"ALTER TABLE {table} DROP CONSTRAINT IF EXISTS {name}")

        op.execute(
            "ALTER TABLE predictions "
            "ALTER COLUMN result TYPE json USING result::json"
        )
        op.execute(
            "ALTER TABLE documents "
            "ALTER COLUMN metadata_json TYPE json USING metadata_json::json"
        )
        return

    op.drop_index("idx_predictions_type_subject_computed", table_name="predictions", if_exists=True)
