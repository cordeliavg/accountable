"""Where the books areas' code, copied from the course, meets this app (docs/specs/api.md):
its database access, its clock, its errors and its people, given this app's pieces.

The routes here are probes added to the test's own app, so each piece is tried the way the
books areas' routes use it, through a real request.
"""

import threading
import time
from datetime import datetime, timedelta

import pytest
from conftest import NOW, TODAY
from sqlalchemy import func, insert, select

from accountable import api, areas, clock, db, sample, users, who
from accountable.auth import CurrentUser
from accountable.auth.standin import ANA
from accountable.fields import field_messages

EVENING_IN_MEXICO = datetime.fromisoformat("2026-12-02T21:00:00-06:00")


@pytest.fixture
def probe(client):
    """The test's app with routes that use the bridge as the books areas do."""
    app = client.app

    @app.get("/api/probe/people")
    def count_people(_user: CurrentUser) -> int:
        with db.reading() as conn:
            return conn.execute(select(func.count()).select_from(db.users)).scalar_one()

    @app.post("/api/probe/settings")
    def save_setting() -> int:
        with db.writing() as conn:
            conn.execute(insert(db.settings).values(key="probe", value="saved"))
            return conn.execute(select(func.count()).select_from(db.settings)).scalar_one()

    @app.get("/api/probe/clock")
    def read_clock(today: api.Today, now: api.Now) -> dict:
        return {"today": today.isoformat(), "now": now.isoformat()}

    @app.get("/api/probe/me")
    def who_am_i(user: CurrentUser) -> str:
        return user

    @app.get("/api/probe/taken")
    def taken() -> None:
        raise api.FieldError({"name": "A product with this name already exists"})

    return client


def test_reading_and_writing_use_the_requests_own_database(probe):
    assert probe.get("/api/probe/people").json() == 1  # Ana, added by her sign-in
    assert probe.post("/api/probe/settings").json() == 1


def test_outside_a_request_they_stop_rather_than_reach_a_database_nobody_chose():
    with pytest.raises(RuntimeError, match="only work while answering a request"), db.reading():
        pass
    with pytest.raises(RuntimeError, match="only work while answering a request"), db.writing():
        pass


def test_a_write_through_the_bridge_and_one_through_conn_run_one_after_the_other(engine):
    """R3 across both ways in: the second save waits for the first instead of failing.
    A save that fails never records itself, so the order shows that too."""
    first_is_open = threading.Event()
    order: list[str] = []

    def bridge_save():
        token = db.current_engine.set(engine)
        try:
            with db.writing() as conn:
                first_is_open.set()
                time.sleep(0.3)  # the other save starts while this one is still open
                conn.execute(insert(db.settings).values(key="bridge", value="first"))
                order.append("bridge")
        finally:
            db.current_engine.reset(token)

    def conn_save():
        first_is_open.wait(5)
        with db.write_transaction(engine) as conn:
            conn.execute(insert(db.settings).values(key="conn", value="second"))
            order.append("conn")

    threads = [threading.Thread(target=bridge_save), threading.Thread(target=conn_save)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=20)

    assert order == ["bridge", "conn"]
    with engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(db.settings)).scalar_one() == 2


def test_today_and_now_are_this_apps_clock(probe):
    assert probe.get("/api/probe/clock").json() == {"today": TODAY.isoformat(), "now": NOW.isoformat()}


def test_today_is_the_persons_own(probe, monkeypatch):
    """R56: worked out in the time zone the browser sends, never the server's."""
    monkeypatch.setattr(clock, "today", lambda: EVENING_IN_MEXICO.astimezone(clock.current_zone()).date())
    in_mexico = probe.get("/api/probe/clock", headers={"X-Time-Zone": "America/Mexico_City"}).json()
    in_utc = probe.get("/api/probe/clock").json()
    assert (in_mexico["today"], in_utc["today"]) == ("2026-12-02", "2026-12-03")


def test_current_user_is_the_signed_in_persons_id(probe):
    assert probe.get("/api/probe/me").json() == ANA.id


def test_a_field_error_answers_in_this_apps_error_shape(probe):
    reply = probe.get("/api/probe/taken")
    assert (reply.status_code, reply.json()) == (
        422,
        {
            "error": {
                "code": "validation_error",
                "message": "A product with this name already exists",
                "fields": {"name": "A product with this name already exists"},
            }
        },
    )


def test_a_books_routes_messages_are_its_areas_and_the_crms_stay_its_own(monkeypatch):
    monkeypatch.setitem(areas.AREA_MESSAGES, "products", {"name": "Enter a name"})
    assert areas.area_messages("/api/products/7") == {"name": "Enter a name"}
    assert areas.area_messages("/api/organizations") is None
    assert areas.area_messages("/health") is None


def test_a_field_inside_a_list_is_keyed_by_its_place():
    errors = [
        {"loc": ("body", "lines", 2, "quantity"), "type": "int_type"},
        {"loc": ("body", "lines", 1), "type": "model_type"},
        {"loc": ("body", "name"), "type": "value_error", "ctx": {"error": ValueError("Enter a name")}},
        {"loc": ("body",), "type": "json_invalid"},
    ]
    assert field_messages(errors, {"quantity": "Enter a quantity", "lines": "Check the lines"}) == {
        "lines.2.quantity": "Enter a quantity",
        "lines.1": "Check the lines",
        "name": "Enter a name",
        "body": "Check this field",
    }


def test_who_names_people_by_display_name_or_email():
    assert users.person("id-1", "Ana Ruiz", "ana@example.com") == users.Person(id="id-1", name="Ana Ruiz")
    assert users.person("id-3", "  ", "sam@example.com") == users.Person(id="id-3", name="sam@example.com")
    assert users.person(None, None, None) is None


def test_the_books_sample_data_is_put_down_to_nobody(conn):
    """R49: it shows as "Sample data"; no made-up teammate is ever added to the team's users."""
    added_at = datetime(2026, 1, 5, 15, 0)
    for number in range(6):
        authorship = sample.put_down_to(number, added_at, TODAY, every=3)
        assert (authorship["created_by"], authorship["updated_by"]) == (None, None)
    users.add_missing_teammates(conn)
    assert conn.execute(select(func.count()).select_from(db.users)).scalar_one() == 0


def test_a_sample_moment_is_on_its_day_in_the_zone_the_sample_data_is_put_back_in():
    with clock.time_zone("America/Mexico_City"):
        assert sample.moment(TODAY, 0) == datetime(2026, 12, 2, 15, 0)  # 9:00 in Mexico City
    assert sample.moment(TODAY, 0) == datetime(2026, 12, 2, 9, 0)


def test_a_changed_sample_record_was_changed_after_it_was_added():
    added_at = datetime(2026, 1, 5, 15, 0)
    authorship = sample.put_down_to(1, added_at, TODAY, every=3)
    assert authorship["created_at"] == added_at
    assert added_at < authorship["updated_at"] <= datetime.combine(TODAY, datetime.min.time()) - timedelta(days=2)


def test_a_save_alters_only_the_fields_that_differ():
    current = users.Person(id="x", name="Pro license")
    assert who.alterations({"id": "x", "name": "Team license"}, current) == {"name": "Team license"}
    assert who.alterations({"id": "x", "name": "Pro license"}, current) == {}
