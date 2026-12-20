"""Create initial database schema

Revision ID: 0001
Revises:
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0001"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "assets",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("asset_id", sa.String(length=32), nullable=False),
        sa.Column("substation", sa.String(length=128), nullable=False),
        sa.Column("state", sa.String(length=64), nullable=False),
        sa.Column("voltage_kv", sa.Integer(), nullable=False),
        sa.Column("capacity_mva", sa.Integer(), nullable=False),
        sa.Column("age_years", sa.Float(), nullable=False),
        sa.Column("manufacturer", sa.String(length=128), nullable=False),
        sa.Column("last_maintenance", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_assets_asset_id", "assets", ["asset_id"], unique=True)
    op.create_index("ix_assets_state", "assets", ["state"], unique=False)
    op.create_index("ix_assets_voltage_kv", "assets", ["voltage_kv"], unique=False)

    op.create_table(
        "predictions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("prediction_type", sa.String(length=64), nullable=False),
        sa.Column("cache_key", sa.String(length=128), nullable=False),
        sa.Column("subject_id", sa.String(length=64), nullable=True),
        sa.Column("result", sa.JSON(), nullable=False),
        sa.Column("computed_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_predictions_prediction_type", "predictions", ["prediction_type"], unique=False)
    op.create_index("ix_predictions_cache_key", "predictions", ["cache_key"], unique=True)
    op.create_index("ix_predictions_subject_id", "predictions", ["subject_id"], unique=False)
    op.create_index("ix_predictions_computed_at", "predictions", ["computed_at"], unique=False)

    op.create_table(
        "llm_insights",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("context_hash", sa.String(length=64), nullable=False),
        sa.Column("scope", sa.String(length=64), nullable=False),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("insight", sa.Text(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_llm_insights_context_hash", "llm_insights", ["context_hash"], unique=True)
    op.create_index("ix_llm_insights_scope", "llm_insights", ["scope"], unique=False)
    op.create_index("ix_llm_insights_expires_at", "llm_insights", ["expires_at"], unique=False)

    op.create_table(
        "corridor_risks",
        sa.Column("segment_id", sa.String(length=64), nullable=False),
        sa.Column("current_ndvi", sa.Float(), nullable=False),
        sa.Column("risk_label", sa.String(length=32), nullable=False),
        sa.Column("ndvi_3m_delta", sa.Float(), nullable=False),
        sa.Column("last_updated", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=True),
        sa.PrimaryKeyConstraint("segment_id"),
    )
    op.create_index("ix_corridor_risks_risk_label", "corridor_risks", ["risk_label"], unique=False)

    op.create_table(
        "documents",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("document_title", sa.String(length=256), nullable=False),
        sa.Column("source_url", sa.String(length=1024), nullable=True),
        sa.Column("source_path", sa.String(length=1024), nullable=True),
        sa.Column("page_number", sa.Integer(), nullable=True),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("metadata_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_documents_document_title", "documents", ["document_title"], unique=False)


def downgrade() -> None:
    op.drop_table("documents")
    op.drop_table("corridor_risks")
    op.drop_table("llm_insights")
    op.drop_table("predictions")
    op.drop_table("assets")
