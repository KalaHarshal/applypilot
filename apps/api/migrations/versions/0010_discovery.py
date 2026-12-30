"""Per-listing score review and expiring board refresh claims."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0010"
down_revision = "0009"


def upgrade():
    op.add_column(
        "vacancies", sa.Column("review", JSONB(), nullable=False, server_default="{}")
    )
    op.add_column("watches", sa.Column("claimed_until", sa.DateTime(timezone=True)))


def downgrade():
    op.drop_column("watches", "claimed_until")
    op.drop_column("vacancies", "review")
