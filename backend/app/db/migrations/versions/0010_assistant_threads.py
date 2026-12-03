"""Add thread_id column to assistant_turns for multi-turn conversations."""

import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("assistant_turns", sa.Column("thread_id", sa.String))
    op.create_index(
        "ix_assistant_turns_thread_id",
        "assistant_turns",
        ["thread_id", "started_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_assistant_turns_thread_id", table_name="assistant_turns")
    op.drop_column("assistant_turns", "thread_id")
