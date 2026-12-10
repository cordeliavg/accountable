"""Shared test setup.

Every test gets a new SQLite database built through the Alembic migrations (copied from one
template, for speed), a fixed clock, small builders for records, and an API client signed in
as Ana through the sign-in stand-in. Settings are always set here, never read from the
environment or .env, so no test reaches Supabase (R5).
"""

import shutil
from datetime import date, datetime

import pytest
from sqlalchemy import insert

from accountable import clock, db, records
from accountable.auth.standin import ANA, PEOPLE
from accountable.db import make_engine
from accountable.migrate import upgrade
from accountable.products.tables import name_key, products
from accountable.rules import stages

TODAY = date(2026, 12, 2)  # a Wednesday
# Test clients call the API as the browser does, by this computer's own address.
LOCAL = "http://127.0.0.1"
NOW = datetime(2026, 12, 2, 15, 0, 0)  # UTC
# A made-up Supabase project for the settings; nothing ever connects to it.
SUPABASE_URL = "https://testproject.supabase.co"


def sqlite_url(path) -> str:
    return f"sqlite:///{path}"


def settings_for(db_path, **changes):
    """Settings for an app on this test's database, in test mode unless `changes` says otherwise."""
    from dataclasses import replace

    from accountable.config import Settings

    settings = Settings(
        database_url=sqlite_url(db_path),
        supabase_url=SUPABASE_URL,
        supabase_publishable_key="sb_publishable_test",
        api_port=0,
        test_mode=changes.pop("test_mode", True),
        frontend_dist=None,
    )
    return replace(settings, **changes)


@pytest.fixture(scope="session")
def template_db(tmp_path_factory):
    path = tmp_path_factory.mktemp("template") / "template.db"
    engine = make_engine(sqlite_url(path))
    upgrade(engine)
    with engine.connect() as conn:
        conn.exec_driver_sql("PRAGMA wal_checkpoint(TRUNCATE)")
    engine.dispose()
    return path


@pytest.fixture
def db_path(template_db, tmp_path):
    path = tmp_path / "accountable.db"
    shutil.copy(template_db, path)
    return path


@pytest.fixture
def engine(db_path):
    engine = make_engine(sqlite_url(db_path))
    yield engine
    engine.dispose()


@pytest.fixture
def conn(engine):
    """A connection inside one transaction, committed at the end of the test."""
    with engine.begin() as connection:
        yield connection


class FakeClock:
    def __init__(self):
        self.today = TODAY
        self.now = NOW


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    fake = FakeClock()
    monkeypatch.setattr(clock, "today", lambda: fake.today)
    monkeypatch.setattr(clock, "now", lambda: fake.now)
    return fake


# Builders


def make_org(conn, name="Acme", by=None, **fields):
    return records.create_organization(conn, name=name, by=by, **fields)


def make_contact(conn, name="Ana Lopez", by=None, **fields):
    return records.create_contact(conn, name=name, by=by, **fields)


def make_deal(conn, name="Deal", organization_id=None, value_cents=100_000, stage="new", by=None, **fields):
    if organization_id is None:
        organization_id = make_org(conn, f"Org for {name}", by=by)
    return stages.create_deal(
        conn, name=name, organization_id=organization_id, value_cents=value_cents, stage=stage, by=by, **fields
    )


def make_activity(conn, description="A note", kind="note", by=None, **fields):
    return records.create_activity(conn, kind=kind, description=description, by=by, **fields)


# The API


def signed_in_client(settings, person=ANA):
    """A test client for an app with these settings, signed in as `person` through the stand-in."""
    from fastapi.testclient import TestClient

    from accountable.main import create_app

    app = create_app(settings)
    return TestClient(app, base_url=LOCAL, headers=headers_for(app, person))


def headers_for(app, person) -> dict[str, str]:
    """The Authorization header for `person`, from this app's stand-in."""
    return {"Authorization": f"Bearer {app.state.standin.token_for(person)}"}


@pytest.fixture
def client(db_path):
    """A test client on this test's own database, with the test-only endpoints mounted,
    signed in as Ana. `headers_for(client.app, LUIS)` sends a request as someone else."""
    with signed_in_client(settings_for(db_path)) as test_client:
        yield test_client


@pytest.fixture
def seeded_client(client):
    response = client.post("/api/test/reset")
    assert response.status_code == 200, response.text
    return client


def error_of(response):
    body = response.json()
    assert set(body) == {"error"}, body
    assert set(body["error"]) == {"code", "message", "fields"}, body
    return body["error"]


# The books areas' tests, copied from the course


@pytest.fixture
def api(client):
    """The course's `api`: this test's client, signed in as Ana, with the course's `db.reading()`
    and `db.writing()` reaching the same database for the test itself."""
    token = db.current_engine.set(client.app.state.engine)
    yield client
    db.current_engine.reset(token)


@pytest.fixture
def sign_in_as(api):
    """Signs the api client in as another of the stand-in's people, by id, and returns it."""

    def switch(person_id: str):
        api.headers.update(headers_for(api.app, next(p for p in PEOPLE if p.id == person_id)))
        return api

    return switch


class Make:
    """Puts records straight in the database, so a test can focus on one thing."""

    def product(self, name: str = "Pro license", **values) -> int:
        """Active, by nobody, like the sample data, unless told otherwise."""
        row = {"unit_price_cents": 4950, **values}
        with db.writing() as conn:
            statement = insert(products).values(name=name, name_key=name_key(name), **row).returning(products.c.id)
            return conn.execute(statement).scalar_one()


@pytest.fixture
def make(api) -> Make:
    return Make()
