"""R56: "today" belongs to the signed-in person, in the time zone their browser sends."""

from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

import pytest

from accountable import clock

# 7 PM on December 2 in Mexico City is already December 3 in UTC.
EVENING_IN_MEXICO = datetime(2026, 12, 3, 1, 0, tzinfo=UTC)


def test_a_known_zone_is_used_and_anything_else_is_utc():
    assert clock.zone_named("America/Mexico_City") == ZoneInfo("America/Mexico_City")
    for name in (None, "", "Mars/Olympus_Mons", "../../etc/passwd", "UTC+6"):
        assert clock.zone_named(name) is UTC, name


def test_the_zone_lasts_only_as_long_as_its_block():
    assert clock.current_zone() is UTC
    with clock.time_zone("Asia/Tokyo"):
        assert clock.current_zone() == ZoneInfo("Asia/Tokyo")
    assert clock.current_zone() is UTC


def test_the_start_of_a_day_is_the_persons_midnight_in_utc():
    with clock.time_zone("America/Mexico_City"):
        assert clock.start_of_day_utc(date(2026, 12, 2)) == datetime(2026, 12, 2, 6, 0)
    assert clock.start_of_day_utc(date(2026, 12, 2)) == datetime(2026, 12, 2, 0, 0)


@pytest.fixture
def evening_in_mexico(monkeypatch):
    """The real `today`, worked out at a fixed moment, in whatever zone the request sent."""
    monkeypatch.setattr(clock, "today", lambda: EVENING_IN_MEXICO.astimezone(clock.current_zone()).date())


def test_a_deal_due_today_is_late_only_where_today_has_passed(client, evening_in_mexico):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    body = {"name": "Due Dec 2", "organization_id": org["id"], "stage": "new", "value_cents": 1}
    deal = client.post("/api/deals", json={**body, "close_date": "2026-12-02"}).json()

    in_mexico = client.get(f"/api/deals/{deal['id']}", headers={"X-Time-Zone": "America/Mexico_City"}).json()
    assert in_mexico["late"] is False
    without_zone = client.get(f"/api/deals/{deal['id']}").json()
    assert without_zone["late"] is True
    unknown = client.get(f"/api/deals/{deal['id']}", headers={"X-Time-Zone": "Nowhere/Special"}).json()
    assert unknown["late"] is True


def test_a_deal_won_in_the_evening_closes_on_the_persons_day(client, evening_in_mexico):
    org = client.post("/api/organizations", json={"name": "Acme"}).json()
    body = {"name": "Won tonight", "organization_id": org["id"], "stage": "new", "value_cents": 1}
    deal = client.post("/api/deals", json=body).json()
    won = client.post(
        f"/api/deals/{deal['id']}/move", json={"stage": "won"}, headers={"X-Time-Zone": "America/Mexico_City"}
    ).json()
    assert won["close_date"] == "2026-12-02"


def test_work_no_request_asks_for_counts_from_the_computers_today():
    """`npm run seed` and the first start have no person's time zone, so they use the computer's."""
    assert clock.computer_zone().utcoffset(None) == datetime.now().astimezone().utcoffset()
    with clock.zone(clock.computer_zone()):
        assert clock.start_of_day_utc(date(2026, 12, 2)) == datetime(2026, 12, 2).astimezone(UTC).replace(tzinfo=None)
