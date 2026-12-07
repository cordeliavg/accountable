"""Brings a database up to date with the Alembic migrations (R2)."""

import logging
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy.engine import Engine

from accountable.db import write_transaction

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"

log = logging.getLogger("accountable")


def upgrade(engine: Engine) -> bool:
    """Runs the migrations not yet run, and says whether they created the tables from nothing.

    It runs in one transaction that holds the write lock, so two servers starting at once,
    such as `npm run dev` and Render, migrate one after the other, and the second sees the
    first's work. A database already at a migration this code doesn't have, from a newer
    branch, is left as it is: each migration works with the code from before it.
    """
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    with write_transaction(engine) as conn:
        current = MigrationContext.configure(conn).get_current_revision()
        if current is not None and not _knows(config, current):
            log.warning("The database is at migration %s, newer than this code's; it's left as it is.", current)
            return False
        config.attributes["connection"] = conn
        command.upgrade(config, "head")
    return current is None


def _knows(config: Config, revision: str) -> bool:
    return any(script.revision == revision for script in ScriptDirectory.from_config(config).walk_revisions())
