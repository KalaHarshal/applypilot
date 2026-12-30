"""Keep approved job-specific LaTeX snapshots."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0008"
down_revision = "0007"


def upgrade():
    op.create_table(
        "tailored_copies",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "target",
            sa.Integer(),
            sa.ForeignKey("postings.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(), nullable=False),
        sa.Column("description", sa.String(), nullable=False),
        sa.Column("analysis", JSONB(), nullable=False),
        sa.Column(
            "created",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_tailored_copies_target", "tailored_copies", ["target"])


def downgrade():
    op.drop_table("tailored_copies")
