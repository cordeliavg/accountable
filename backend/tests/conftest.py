"""Shared test setup.

Every test gets a new database built through the Alembic migration (copied from one
template, for speed), a fixed clock, and small builders for records.
"""

import shutil
from datetime import date, datetime

import pytest

from accountable import clock
from accountable.db import make_engine
from accountable.migrate import upgrade
from accountable import records
from accountable.rules import stages

TODAY = date(2026, 12, 2)  # a Wednesday
# Test clients call the API as the browser does, by this computer's own address.
LOCAL = "http://127.0.0.1"
NOW = datetime(2026, 12, 2, 15, 0, 0)  # UTC


@pytest.fixture(scope="session")
def template_db(tmp_path_factory):
    path = tmp_path_factory.mktemp("template") / "template.db"
    engine = make_engine(path)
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
    engine = make_engine(db_path)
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


def make_org(conn, name="Acme", **fields):
    return records.create_organization(conn, name=name, **fields)


def make_contact(conn, name="Ana Lopez", **fields):
    return records.create_contact(conn, name=name, **fields)


def make_deal(conn, name="Deal", organization_id=None, value_cents=100_000, stage="new", **fields):
    if organization_id is None:
        organization_id = make_org(conn, f"Org for {name}")
    return stages.create_deal(
        conn, name=name, organization_id=organization_id, value_cents=value_cents, stage=stage, **fields
    )


def make_activity(conn, description="A note", kind="note", **fields):
    return records.create_activity(conn, kind=kind, description=description, **fields)


# The API


@pytest.fixture
def client(db_path):
    """A test client on this test's own database, with the test-only endpoints mounted."""
    from fastapi.testclient import TestClient

    from accountable.config import Settings
    from accountable.main import create_app

    app = create_app(Settings(db_path=db_path, api_port=0, test_mode=True))
    with TestClient(app, base_url=LOCAL) as test_client:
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
