"""R59: the list filters made for the Copilot, against hand-made data with known answers.

Deals: open only, a close date range, late (R10) and idle; the list's total value.
Contacts: idle. Today is Wednesday, December 2, 2026 (conftest).
"""

from datetime import UTC, date, datetime

import pytest
from conftest import NOW, error_of, make_activity, make_contact, make_deal

from accountable import clock
from accountable.records import update_contact
from accountable.rules import stages

MEXICO = {"X-Time-Zone": "America/Mexico_City"}


def deal_names(client, headers=None, **params):
    response = client.get("/api/deals", params={"page_size": 100, **params}, headers=headers)
    assert response.status_code == 200, response.text
    return sorted(item["name"] for item in response.json()["items"])


def contact_names(client, headers=None, **params):
    response = client.get("/api/contacts", params={"page_size": 100, **params}, headers=headers)
    assert response.status_code == 200, response.text
    return sorted(item["name"] for item in response.json()["items"])


@pytest.fixture
def at(fixed_clock):
    """Sets the moment the next records are added at, for the idle rule."""

    def set_now(moment: datetime) -> None:
        fixed_clock.now = moment

    yield set_now
    fixed_clock.now = NOW


# Open, close dates and late


@pytest.fixture
def dated_deals(engine):
    with engine.begin() as conn:
        make_deal(conn, "Closes Nov 30", close_date=date(2026, 11, 30))
        make_deal(conn, "Closes Dec 1", close_date=date(2026, 12, 1))
        make_deal(conn, "Closes Dec 2", close_date=date(2026, 12, 2))
        make_deal(conn, "Closes Dec 31", close_date=date(2026, 12, 31))
        make_deal(conn, "Closes Jan 1", close_date=date(2027, 1, 1))
        make_deal(conn, "No close date")
        make_deal(conn, "Won Dec 1", stage="won", close_date=date(2026, 12, 1))
        make_deal(conn, "Lost Nov 30", stage="lost", close_date=date(2026, 11, 30))


def test_open_only_leaves_won_and_lost_out(client, dated_deals):
    assert "Won Dec 1" in deal_names(client)
    found = deal_names(client, open="true")
    assert "Won Dec 1" not in found and "Lost Nov 30" not in found
    assert len(found) == 6


def test_close_dates_from_and_to_include_both_ends(client, dated_deals):
    assert deal_names(client, close_from="2026-12-01", close_to="2026-12-31") == [
        "Closes Dec 1",
        "Closes Dec 2",
        "Closes Dec 31",
        "Won Dec 1",
    ]
    assert deal_names(client, close_from="2026-12-31") == ["Closes Dec 31", "Closes Jan 1"]
    assert deal_names(client, close_to="2026-11-30") == ["Closes Nov 30", "Lost Nov 30"]
    assert deal_names(client, open="true", close_from="2026-12-01", close_to="2026-12-31") == [
        "Closes Dec 1",
        "Closes Dec 2",
        "Closes Dec 31",
    ]


def test_late_is_an_open_deal_past_its_close_date(client, dated_deals):
    late = client.get("/api/deals", params={"late": "true"}).json()
    assert sorted(item["name"] for item in late["items"]) == ["Closes Dec 1", "Closes Nov 30"]
    assert all(item["late"] for item in late["items"])


def test_late_follows_the_persons_today_around_midnight(client, dated_deals, monkeypatch):
    # 7 PM on December 2 in Mexico City is already December 3 in UTC.
    evening = datetime(2026, 12, 3, 1, 0, tzinfo=UTC)
    monkeypatch.setattr(clock, "today", lambda: evening.astimezone(clock.current_zone()).date())
    assert "Closes Dec 2" not in deal_names(client, MEXICO, late="true")
    assert "Closes Dec 2" in deal_names(client, late="true")


@pytest.mark.parametrize(
    "params, field",
    [
        ({"close_from": "2026-13-01"}, "close_from"),
        ({"close_to": "tomorrow"}, "close_to"),
        ({"idle_days": "0"}, "idle_days"),
        ({"idle_days": "a month"}, "idle_days"),
    ],
)
def test_a_bad_filter_is_refused_with_a_field_error(client, params, field):
    response = client.get("/api/deals", params=params)
    assert response.status_code == 422
    error = error_of(response)
    assert list(error["fields"]) == [field]
    assert error["message"] == error["fields"][field]


def test_a_bad_contact_filter_is_refused_with_a_field_error(client):
    response = client.get("/api/contacts", params={"idle_days": "-3"})
    assert response.status_code == 422
    assert list(error_of(response)["fields"]) == ["idle_days"]


# The total value


def test_the_total_value_covers_every_match_beyond_the_first_page(client, engine):
    with engine.begin() as conn:
        make_deal(conn, "First")  # $1,000.00
        for i in range(29):
            make_deal(conn, f"Deal {i:02d}", value_cents=250_00)
        make_deal(conn, "Won one", stage="won", value_cents=999_00)
    page = client.get("/api/deals", params={"open": "true"}).json()
    assert (len(page["items"]), page["total"]) == (25, 30)
    assert page["total_value_cents"] == 1_000_00 + 29 * 250_00
    assert client.get("/api/deals", params={"q": "nothing like it"}).json()["total_value_cents"] == 0


# Idle deals: today is December 2, so 30 days before is November 2.


@pytest.fixture
def idle_deals(engine, at):
    with engine.begin() as conn:
        at(datetime(2026, 10, 1, 12))
        quiet = make_deal(conn, "Quiet since added")
        moved = make_deal(conn, "Moved Nov 15")
        noted = make_deal(conn, "Note Nov 15")
        old_note = make_deal(conn, "Note Oct 5")
        won = make_deal(conn, "Won long ago")
        stages.move_deal(conn, won, "won", by=None)
        at(datetime(2026, 11, 20, 12))
        make_deal(conn, "Added Nov 20")
        at(datetime(2026, 11, 15, 12))
        stages.move_deal(conn, moved, "proposal", by=None)
        make_activity(conn, deal_id=noted, occurred_at=datetime(2026, 11, 15, 9))
        make_activity(conn, deal_id=old_note, occurred_at=datetime(2026, 10, 5, 9))
        at(datetime(2026, 10, 1, 12))
        just_in = make_deal(conn, "Last Nov 2 00:00 UTC")
        just_out = make_deal(conn, "Last Nov 1 23:59 UTC")
        make_activity(conn, deal_id=just_in, occurred_at=datetime(2026, 11, 2, 0, 0))
        make_activity(conn, deal_id=just_out, occurred_at=datetime(2026, 11, 1, 23, 59))
        evening = make_deal(conn, "Last Nov 2 03:00 UTC")
        make_activity(conn, deal_id=evening, occurred_at=datetime(2026, 11, 2, 3, 0))
    return quiet


def test_idle_deals_count_stage_changes_activities_and_the_date_added(client, idle_deals):
    assert deal_names(client, idle_days=30) == [
        "Last Nov 1 23:59 UTC",
        "Note Oct 5",
        "Quiet since added",
    ]


def test_idle_counts_days_in_the_persons_time_zone(client, idle_deals):
    # Midnight on November 2 in Mexico City is 6 AM UTC, so 3 AM UTC is still November 1 there.
    assert deal_names(client, MEXICO, idle_days=30) == [
        "Last Nov 1 23:59 UTC",
        "Last Nov 2 00:00 UTC",
        "Last Nov 2 03:00 UTC",
        "Note Oct 5",
        "Quiet since added",
    ]


def test_idle_deals_keep_the_other_filters(client, idle_deals):
    assert deal_names(client, idle_days=30, q="note") == ["Note Oct 5"]
    # Added October 1, 62 days ago; the October 5 note was 58 days ago.
    assert deal_names(client, idle_days=60) == ["Quiet since added"]
    assert deal_names(client, idle_days=90) == []


# Idle contacts


@pytest.fixture
def idle_contacts(engine, at):
    with engine.begin() as conn:
        at(datetime(2026, 10, 1, 12))
        make_contact(conn, "Quiet Contact")
        called = make_contact(conn, "Called Nov 20")
        status = make_contact(conn, "Status Nov 20")
        old_call = make_contact(conn, "Called Oct 3")
        at(datetime(2026, 11, 25, 12))
        make_contact(conn, "Added Nov 25")
        make_activity(conn, kind="call", contact_id=called, occurred_at=datetime(2026, 11, 20, 9))
        make_activity(conn, kind="call", contact_id=old_call, occurred_at=datetime(2026, 10, 3, 9))
        at(datetime(2026, 11, 20, 12))
        update_contact(conn, status, {"status": "qualified"}, by=None)
        at(datetime(2026, 10, 1, 12))
        evening = make_contact(conn, "Called Nov 2 03:00 UTC")
        make_activity(conn, kind="call", contact_id=evening, occurred_at=datetime(2026, 11, 2, 3, 0))


def test_idle_contacts_count_their_timeline_and_the_date_added(client, idle_contacts):
    assert contact_names(client, idle_days=30) == ["Called Oct 3", "Quiet Contact"]
    assert contact_names(client, MEXICO, idle_days=30) == ["Called Nov 2 03:00 UTC", "Called Oct 3", "Quiet Contact"]
    assert contact_names(client, idle_days=30, status="lead") == ["Called Oct 3", "Quiet Contact"]
