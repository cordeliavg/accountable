"""R2: migrations 0002 to 0005 upgrade a database from before them, keep its data, and leave it
one that code from before still runs on."""

from datetime import datetime

import pytest
from alembic import command
from alembic.config import Config
from conftest import sqlite_url
from sqlalchemy import column, insert, inspect, select, table, text

from accountable.company.tables import company_logo, company_settings
from accountable.db import activities, contacts, make_engine, organizations
from accountable.migrate import MIGRATIONS, upgrade
from accountable.products.tables import products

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


def test_a_database_a_newer_branch_migrated_is_left_as_it_is(tmp_path, caplog):
    """R2: `npm run dev` on a later branch migrates the shared database past this code, which
    must still start on it, as Render's older code does."""
    engine = make_engine(sqlite_url(tmp_path / "newer.db"))
    upgrade(engine)
    with engine.begin() as conn:
        conn.execute(text("UPDATE alembic_version SET version_num = '9999'"))
    with caplog.at_level("WARNING", logger="accountable"):
        assert upgrade(engine) is False
    with engine.connect() as conn:
        assert conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one() == "9999"
    assert "9999" in caplog.text
    engine.dispose()


@pytest.fixture
def database_at_0002(tmp_path):
    """A database at migration 0002, with rows as code from then wrote them."""
    engine = make_engine(sqlite_url(tmp_path / "at-0002.db"))
    migrate_to(engine, "0002")
    with engine.begin() as conn:
        insert_old_rows(conn)
    yield engine
    engine.dispose()


def test_0003_adds_the_products_table_and_code_from_before_it_still_runs(database_at_0002):
    assert upgrade(database_at_0002) is False
    columns = {c["name"] for c in inspect(database_at_0002).get_columns("products")}
    assert columns == {
        "id",
        "name",
        "name_key",
        "search_name",
        "description",
        "unit_price_cents",
        "active",
        "created_at",
        "updated_at",
        "created_by",
        "updated_by",
    }
    unique = {i["name"] for i in inspect(database_at_0002).get_indexes("products") if i["unique"]}
    assert unique == {"ix_products_name_key"}
    with database_at_0002.begin() as conn:
        insert_old_rows(conn, "Written by code from before 0003")
    assert "Written by code from before 0003" in _organization_names(database_at_0002)


def test_0003_never_reuses_a_products_id(database_at_0002):
    upgrade(database_at_0002)
    product = {"name": "Kiosk", "name_key": "kiosk", "unit_price_cents": 1, "created_at": THEN}
    with database_at_0002.begin() as conn:
        first = conn.execute(insert(products).values(**product)).inserted_primary_key[0]
        conn.execute(products.delete())
        second = conn.execute(insert(products).values(**product)).inserted_primary_key[0]
    assert second == first + 1


def test_0003_can_be_undone(database_at_0002):
    upgrade(database_at_0002)
    migrate_to(database_at_0002, "0002", direction="downgrade")
    assert "products" not in set(inspect(database_at_0002).get_table_names())
    assert _organization_names(database_at_0002) == ["Old org"]


def _organization_names(engine):
    with engine.connect() as conn:
        return conn.execute(select(column("name")).select_from(table("organizations"))).scalars().all()


@pytest.fixture
def database_at_0003(tmp_path):
    """A database at migration 0003, such as the team's before quotes, with rows as code from then wrote them."""
    engine = make_engine(sqlite_url(tmp_path / "at-0003.db"))
    migrate_to(engine, "0003")
    with engine.begin() as conn:
        insert_old_rows(conn)
    yield engine
    engine.dispose()


QUOTES_TABLES = {"company_settings", "company_logo", "number_counters", "quotes", "quote_lines"}


def test_0004_adds_the_quotes_tables_and_code_from_before_it_still_runs(database_at_0003):
    assert upgrade(database_at_0003) is False
    assert QUOTES_TABLES <= set(inspect(database_at_0003).get_table_names())
    unique = {i["name"] for i in inspect(database_at_0003).get_indexes("quotes") if i["unique"]}
    assert unique == {"ix_quotes_one_accepted_per_deal"}
    with database_at_0003.begin() as conn:
        insert_old_rows(conn, "Written by code from before 0004")
    assert "Written by code from before 0004" in _organization_names(database_at_0003)


def test_0004_gives_a_database_that_existed_the_defaults_never_the_made_up_company(database_at_0003):
    """R79: the team's database starts with blank details, so no made-up name reaches a real quote."""
    upgrade(database_at_0003)
    with database_at_0003.connect() as conn:
        [settings] = conn.execute(select(company_settings)).all()
        logos = conn.execute(select(company_logo)).all()
    assert dict(settings._mapping) | {"created_at": None, "updated_at": None} == {
        "id": 1,
        "company_name": None,
        "address": None,
        "email": None,
        "phone": None,
        "tax_label": "Sales tax",
        "tax_rate": 0,
        "payment_terms_days": 30,
        "quote_prefix": "QT-",
        "invoice_prefix": "INV-",
        "invoice_design": "classic",
        "accent_color": "#073B4C",
        "opening_balance_cents": None,
        "opening_balance_on": None,
        "created_at": None,
        "updated_at": None,
        "updated_by": None,
    }
    assert logos == []


def test_0004_can_be_undone(database_at_0003):
    upgrade(database_at_0003)
    migrate_to(database_at_0003, "0003", direction="downgrade")
    assert not QUOTES_TABLES & set(inspect(database_at_0003).get_table_names())
    assert _organization_names(database_at_0003) == ["Old org"]


@pytest.fixture
def database_at_0004(tmp_path):
    """A database at migration 0004, such as the team's before invoices, with rows as code from then wrote them."""
    engine = make_engine(sqlite_url(tmp_path / "at-0004.db"))
    migrate_to(engine, "0004")
    with engine.begin() as conn:
        insert_old_rows(conn)
    yield engine
    engine.dispose()


INVOICES_TABLES = {"invoices", "invoice_lines", "payments", "journal_entries", "journal_lines"}


def test_0005_adds_the_invoices_and_books_tables_and_code_from_before_it_still_runs(database_at_0004):
    assert upgrade(database_at_0004) is False
    assert INVOICES_TABLES <= set(inspect(database_at_0004).get_table_names())
    unique = {i["name"] for i in inspect(database_at_0004).get_indexes("invoices") if i["unique"]}
    assert unique == {"ix_invoices_number", "ix_invoices_quote_id"}
    with database_at_0004.begin() as conn:
        insert_old_rows(conn, "Written by code from before 0005")
        # Code from before 0005 saves the company settings without the opening balance's columns.
        conn.execute(text("UPDATE company_settings SET company_name = 'Old company' WHERE id = 1"))
    assert "Written by code from before 0005" in _organization_names(database_at_0004)


def test_0005_leaves_no_opening_balance_and_posts_nothing(database_at_0004):
    """R125: the tables are new and the opening balance starts blank, so there's nothing to post."""
    upgrade(database_at_0004)
    with database_at_0004.connect() as conn:
        [settings] = conn.execute(select(company_settings)).all()
        entries = conn.execute(text("SELECT count(*) FROM journal_entries")).scalar_one()
    assert (settings.opening_balance_cents, settings.opening_balance_on) == (None, None)
    assert entries == 0


def test_0005_keeps_the_opening_balance_together(database_at_0004):
    """The database refuses an amount without its date, as the form does (R119)."""
    upgrade(database_at_0004)
    with pytest.raises(Exception, match="CHECK constraint failed"), database_at_0004.begin() as conn:
        conn.execute(text("UPDATE company_settings SET opening_balance_cents = 100 WHERE id = 1"))


def test_0005_can_be_undone(database_at_0004):
    upgrade(database_at_0004)
    migrate_to(database_at_0004, "0004", direction="downgrade")
    assert not INVOICES_TABLES & set(inspect(database_at_0004).get_table_names())
    columns = {c["name"] for c in inspect(database_at_0004).get_columns("company_settings")}
    assert not {"opening_balance_cents", "opening_balance_on"} & columns
    assert _organization_names(database_at_0004) == ["Old org"]


@pytest.fixture
def database_at_0005(tmp_path):
    """A database at migration 0005, such as the team's before bills, with rows as code from then wrote them."""
    engine = make_engine(sqlite_url(tmp_path / "at-0005.db"))
    migrate_to(engine, "0005")
    with engine.begin() as conn:
        insert_old_rows(conn)
    yield engine
    engine.dispose()


def test_0006_adds_the_bills_table_and_code_from_before_it_still_runs(database_at_0005):
    assert upgrade(database_at_0005) is False
    assert "bills" in inspect(database_at_0005).get_table_names()
    unique = {i["name"] for i in inspect(database_at_0005).get_indexes("bills") if i["unique"]}
    assert unique == {"ix_bills_supplier_number"}
    with database_at_0005.begin() as conn:
        insert_old_rows(conn, "Written by code from before 0006")
        entries = conn.execute(text("SELECT count(*) FROM journal_entries")).scalar_one()
    assert "Written by code from before 0006" in _organization_names(database_at_0005)
    assert entries == 0  # nothing to post (R125)


def test_0006_can_be_undone(database_at_0005):
    upgrade(database_at_0005)
    migrate_to(database_at_0005, "0005", direction="downgrade")
    assert "bills" not in inspect(database_at_0005).get_table_names()
    assert _organization_names(database_at_0005) == ["Old org"]
