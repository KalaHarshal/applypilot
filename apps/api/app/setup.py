import os

from alembic import command
from alembic.config import Config
from sqlalchemy import select

from app.db import Session, Vacancy
from app.matching import MATCHER_VERSION, extract
from app.seed import seed, seed_discovery

if __name__ == "__main__":
    mode = os.getenv("WORKSPACE", "demo")
    if mode not in {"demo", "personal"}:
        raise SystemExit("WORKSPACE must be demo or personal")
    command.upgrade(Config("alembic.ini"), "head")
    with Session.begin() as db:
        stale = select(Vacancy).where(
            Vacancy.analysis["matcher"].astext.is_distinct_from(str(MATCHER_VERSION))
        )
        for row in db.scalars(stale.execution_options(yield_per=100)):
            row.review = {}
            row.analysis = extract(row.payload["description"])
    if mode == "demo":
        seed()
        seed_discovery()
    print(f"Database ready ({mode})")
