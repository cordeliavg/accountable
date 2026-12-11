"""Shared test setup.

Every test gets a new SQLite database built through the Alembic migrations (copied from one
template, for speed), a fixed clock, small builders for records, and an API client signed in
as Ana through the sign-in stand-in. Settings are always set here, never read from the
environment or .env, so no test reaches Supabase (R5).
"""

import shutil
from collections.abc import Generator
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

import pytest
from sqlalchemy import delete, insert, select, update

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
def database(engine, monkeypatch):
    """The course's `database`: db.reading() and db.writing() reach this test's own database with
    no app running, from any thread too, as the course's tests of numbers taken at once need."""
    monkeypatch.setattr(db, "current_engine", ContextVar("accountable_engine", default=engine))
    return engine


@pytest.fixture
def sign_in_as(api):
    """Signs the api client in as another of the stand-in's people, by id, and returns it."""

    def switch(person_id: str):
        api.headers.update(headers_for(api.app, next(p for p in PEOPLE if p.id == person_id)))
        return api

    return switch


# The course's fixed day, for the tests copied from it whose dates, and recorded PDFs, are its own.
COURSE_TODAY = date(2026, 10, 31)
COURSE_NOW = datetime(2026, 10, 31, 15, 0, 0)


@pytest.fixture
def courses_day(fixed_clock):
    """Makes this app's fixed clock the course's, so a test copied from it keeps its dates."""
    fixed_clock.today, fixed_clock.now = COURSE_TODAY, COURSE_NOW


class Make:
    """Puts records straight in the database, so a test can focus on one thing. The CRM's records
    go in through this app's own rules, by nobody, like the sample data, unless someone is named."""

    def organization(self, name: str = "Harbor & Pine", **values) -> int:
        with db.writing() as conn:
            return make_org(conn, name, **values)

    def contact(self, name: str = "Sam Carter", **values) -> int:
        with db.writing() as conn:
            return make_contact(conn, name, **values)

    def deal(self, name: str = "Annual support", *, user_id: str | None = None, organization_id=None, **values) -> int:
        """At New and worth $10,000.00 unless told otherwise. With no organization given, it has
        none, as a deal whose organization was deleted on its own (R34): this app adds a deal only
        with one, so it's added with one, which is then taken away."""
        row = {"stage": "new", "value_cents": 1_000_000, "close_date": date(2026, 12, 1), **values}
        with db.writing() as conn:
            holder = organization_id or make_org(conn, f"Organization for {name}")
            deal_id = make_deal(conn, name, organization_id=holder, by=user_id, **row)
            if organization_id is None:
                conn.execute(update(db.deals).where(db.deals.c.id == deal_id).values(organization_id=None))
                conn.execute(delete(db.organizations).where(db.organizations.c.id == holder))
            return deal_id

    def product(self, name: str = "Pro license", **values) -> int:
        """Active, by nobody, like the sample data, unless told otherwise."""
        row = {"unit_price_cents": 4950, **values}
        with db.writing() as conn:
            statement = insert(products).values(name=name, name_key=name_key(name), **row).returning(products.c.id)
            return conn.execute(statement).scalar_one()


@pytest.fixture
def make(api) -> Make:
    return Make()


@pytest.fixture
def deal_row(api):
    def read(deal_id: int):
        with db.reading() as conn:
            return conn.execute(select(db.deals).where(db.deals.c.id == deal_id)).one()

    return read


@pytest.fixture
def contact_row(api):
    def read(contact_id: int):
        with db.reading() as conn:
            return conn.execute(select(db.contacts).where(db.contacts.c.id == contact_id)).one()

    return read


@dataclass
class Billing:
    """The course's: a won deal for Harbor & Pine, with Sam Carter as its main contact, three
    products, and the company's details saved. Its invoices' helpers come with the invoices."""

    api: Any
    organization: int
    contact: int
    deal: int
    products: dict[str, int]

    @contextmanager
    def on(self, day: date) -> Generator[None]:
        """Today is this day for the requests inside."""
        self.api.app.dependency_overrides[db.local_today] = lambda: day
        try:
            yield
        finally:
            self.api.app.dependency_overrides.pop(db.local_today, None)

    def line(self, product: str, **values: Any) -> dict[str, Any]:
        return {"product_id": self.products[product], **values}


@pytest.fixture
def billing(api, make, courses_day) -> Billing:
    organization = make.organization("Harbor & Pine")
    contact = make.contact("Sam Carter", email="sam@harbor.example", organization_id=organization)
    deal = make.deal(
        "Annual support", stage="won", close_date=COURSE_TODAY, organization_id=organization, main_contact_id=contact
    )
    products = {
        "Pro license": make.product("Pro license", unit_price_cents=4950, description="One named user"),
        "Annual support plan": make.product("Annual support plan", unit_price_cents=360000),
        "Training day": make.product("Training day", unit_price_cents=125000, description="Up to 12 people"),
    }
    saved = api.patch(
        "/api/company",
        json={
            "company_name": "Plainsong Systems",
            "address": "48 Orchard Row\nBrooklyn, NY 11201",
            "email": "accounts@plainsong.example",
            "phone": "(718) 555-0142",
            "tax_label": "Sales tax",
            "tax_rate": "8.875",
        },
    )
    assert saved.status_code == 200, saved.text
    return Billing(api=api, organization=organization, contact=contact, deal=deal, products=products)


@pytest.fixture
def open_deal(billing, make) -> int:
    """A deal in Proposal for Harbor & Pine, with Sam Carter as its main contact, which can take quotes."""
    return make.deal("Renewal", stage="proposal", organization_id=billing.organization, main_contact_id=billing.contact)
