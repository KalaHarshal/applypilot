"""Review suggestions before changing the pipeline."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0009"
down_revision = "0008"


def upgrade():
    op.create_table(
        "inbox_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("fingerprint", sa.String(64), unique=True, nullable=False),
        sa.Column("received", sa.DateTime(timezone=True), nullable=False),
        sa.Column("candidates", JSONB(), nullable=False),
        *[
            sa.Column(field, sa.String(), nullable=False)
            for field in ("subject", "source", "proposal", "signal", "status")
        ],
    )
    op.create_index("ix_inbox_items_status", "inbox_items", ["status"])


def downgrade():
    op.drop_table("inbox_items")
