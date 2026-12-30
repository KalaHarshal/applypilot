"""Retain the canonical link for lookup and distinguish roles on shared careers pages."""

import sqlalchemy as sa
from alembic import op

from app.identity import role_key

revision = "0011"
down_revision = "0010"


def rekey(table, upgrade):
    db = op.get_bind()
    fields = (
        "company,title"
        if table == "postings"
        else "payload->>'company',payload->>'title'"
    )
    last = 0
    while True:
        rows = db.execute(
            sa.text(
                f"SELECT id,url_key,{fields} FROM {table} WHERE url_key IS NOT NULL AND id>:last ORDER BY id LIMIT 500"
            ),
            {"last": last},
        ).all()
        if not rows:
            break
        db.execute(
            sa.text(f"UPDATE {table} SET fingerprint=:key WHERE id=:id"),
            [
                {"key": role_key(key, company, title) if upgrade else key, "id": number}
                for number, key, company, title in rows
            ],
        )
        last = rows[-1][0]


def upgrade():
    for table, condition in (
        ("postings", "url <> ''"),
        ("vacancies", "payload->>'url' <> ''"),
    ):
        op.add_column(table, sa.Column("url_key", sa.String(64)))
        op.execute(f"UPDATE {table} SET url_key=fingerprint WHERE {condition}")
        rekey(table, True)
    op.create_index("ix_postings_url_key", "postings", ["url_key"])


def downgrade():
    if op.get_bind().scalar(
        sa.text(
            "SELECT 1 FROM postings WHERE url_key IS NOT NULL GROUP BY url_key HAVING count(*)>1 LIMIT 1"
        )
    ):
        raise RuntimeError(
            "Shared-link applications exist. Restore the pre-upgrade backup into a separate database to use the old version."
        )
    op.drop_index("ix_postings_url_key", table_name="postings")
    for table in ("postings", "vacancies"):
        rekey(table, False)
        op.drop_column(table, "url_key")
