"""R2: migration 0002 upgrades a database from before it, keeps its data, and leaves it one that
code from before still runs on."""

from datetime import datetime

import pytest
from alembic import command
from alembic.config import Config
from conftest import sqlite_url
from sqlalchemy import column, insert, inspect, select, table

from accountable.db import activities, contacts, make_engine, organizations
from accountable.migrate import MIGRATIONS, upgrade

THEN = datetime(2026, 11, 1, 9, 0)


def migrate_to(engine, revision, direction="upgrade"):
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    with engine.begin() as conn:
        config.attributes["connection"] = conn
        getattr(command, direction)(config, revision)


@pytest.fixture
def old_database(tmp_path):
    """A database at migration 0001, with a row of each kind written as code from then wrote them."""
    engine = make_engine(sqlite_url(tmp_path / "old.db"))
    migrate_to(engine, "0001")
    with engine.begin() as conn:
        insert_old_rows(conn)
    yield engine
    engine.dispose()


def insert_old_rows(conn, name="Old org"):
    """Only the columns code from before 0002 sets: no people, and no activities.updated_at."""
    stamps = {"created_at": THEN, "updated_at": THEN}
    folded = name.lower()
    conn.execute(insert(organizations).values(name=name, name_key=folded, search_text=folded, **stamps))
    contact = conn.execute(
        insert(contacts).values(name=name, name_key=folded, search_text=folded, **stamps)
    ).inserted_primary_key[0]
    conn.execute(
        insert(activities).values(
            kind="note", description="Old note", contact_id=contact, occurred_at=THEN, created_at=THEN
        )
    )


def test_0002_keeps_the_data_and_fills_activities_updated_at(old_database):
    assert upgrade(old_database) is False  # the tables were already there, so no sample data
    with old_database.connect() as conn:
        assert conn.execute(select(column("name")).select_from(table("organizations"))).scalars().all() == ["Old org"]
        row = conn.execute(select(activities.c.updated_at, activities.c.created_by, activities.c.updated_by)).one()
        # Rows written by older code stay readable by the new code's queries.
        assert conn.execute(select(column("created_by")).select_from(table("organizations"))).scalar_one() is None
    assert row == (THEN, None, None)
    tables = set(inspect(old_database).get_table_names())
    assert {"users", "user_settings", "settings"} <= tables


def test_code_from_before_0002_still_writes_after_it(old_database):
    upgrade(old_database)
    with old_database.begin() as conn:
        insert_old_rows(conn, "Written by old code")
    with old_database.connect() as conn:
        names = conn.execute(select(column("name")).select_from(table("organizations"))).scalars().all()
    assert "Written by old code" in names


def test_0002_can_be_undone(old_database):
    upgrade(old_database)
    migrate_to(old_database, "0001", direction="downgrade")
    tables = set(inspect(old_database).get_table_names())
    assert "users" not in tables and "user_settings" not in tables
    assert "created_by" not in {c["name"] for c in inspect(old_database).get_columns("organizations")}
    with old_database.connect() as conn:
        assert conn.execute(select(column("name")).select_from(table("organizations"))).scalars().all() == ["Old org"]
