"""Brings a database up to date with the Alembic migrations (R2)."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from sqlalchemy.engine import Engine

from accountable.db import write_transaction

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"


def upgrade(engine: Engine) -> bool:
    """Runs the migrations not yet run, and says whether they created the tables from nothing.

    It runs in one transaction that holds the write lock, so two servers starting at once,
    such as `npm run dev` and Render, migrate one after the other, and the second sees the
    first's work.
    """
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    with write_transaction(engine) as conn:
        created = MigrationContext.configure(conn).get_current_revision() is None
        config.attributes["connection"] = conn
        command.upgrade(config, "head")
    return created
