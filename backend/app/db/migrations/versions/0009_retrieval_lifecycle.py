"""Retain exact Dataset B inputs and track retrieval readiness."""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "run_metadata_snapshots",
        sa.Column("run_id", sa.String, sa.ForeignKey("analysis_runs.run_id"), primary_key=True),
        sa.Column("source_version", sa.String, nullable=False),
        sa.Column("sha256", sa.String(64)),
        sa.Column("content", sa.LargeBinary),
        sa.CheckConstraint("(content IS NULL) = (sha256 IS NULL)"),
    )
    op.create_table(
        "application_retrieval_status",
        sa.Column("run_id", sa.String, sa.ForeignKey("analysis_runs.run_id"), primary_key=True),
        sa.Column("index_version", sa.String, primary_key=True),
        sa.Column("status", sa.String, nullable=False),
        sa.CheckConstraint("status IN ('ready', 'failed')"),
    )


def downgrade() -> None:
    op.drop_table("application_retrieval_status")
    op.drop_table("run_metadata_snapshots")
