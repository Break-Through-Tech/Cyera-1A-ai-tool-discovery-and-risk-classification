"""Add versioned embeddings for observed Tool Candidates."""

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "application_retrieval_records",
        sa.Column("record_id", sa.Integer, primary_key=True),
        sa.Column("run_id", sa.String, nullable=False),
        sa.Column("candidate_number", sa.Integer, nullable=False),
        sa.Column("slot", sa.String, nullable=False),
        sa.Column("index_version", sa.String, nullable=False),
        sa.Column("source_hash", sa.String(64), nullable=False),
        sa.Column("search_text", sa.Text, nullable=False),
        sa.Column("source", sa.JSON, nullable=False),
        sa.Column("dimensions", sa.Integer, nullable=False),
        sa.Column("embedding", sa.LargeBinary, nullable=False),
        sa.Column("active", sa.Boolean, nullable=False),
        sa.ForeignKeyConstraint(
            ["run_id", "candidate_number"],
            ["tool_candidates.run_id", "tool_candidates.candidate_number"],
        ),
        sa.UniqueConstraint("run_id", "candidate_number", "slot", "index_version", "source_hash"),
        sa.CheckConstraint("dimensions > 0 AND length(embedding) = dimensions * 4"),
    )
    op.create_index(
        "uq_application_retrieval_active",
        "application_retrieval_records",
        ["run_id", "candidate_number", "slot", "index_version"],
        unique=True,
        sqlite_where=sa.text("active"),
    )


def downgrade() -> None:
    op.drop_table("application_retrieval_records")
