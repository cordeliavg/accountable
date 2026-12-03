"""R36-R39, Concern 6, Risks 1 and 13: dashboard figures against hand-made data."""

import time
from datetime import date, datetime

import pytest
from conftest import TODAY, make_activity, make_contact, make_deal, make_org

from accountable.db import deals
from accountable.rules import stages
from accountable.rules.dashboard import dashboard, range_months


def closed(conn, org, name, stage, close, dollars):
    deal_id = make_deal(conn, name=name, organization_id=org, stage=stage, value_cents=dollars * 100, close_date=close)
    return deal_id


@pytest.fixture
def closed_deals(conn):
    org = make_org(conn)
    closed(conn, org, "Dec won", "won", date(2026, 12, 1), 10_000)
    closed(conn, org, "Nov won", "won", date(2026, 11, 15), 20_000)
    closed(conn, org, "Jul won", "won", date(2026, 7, 10), 5_000)
    closed(conn, org, "Mar won", "won", date(2026, 3, 3), 7_000)
    closed(conn, org, "Last Dec won", "won", date(2025, 12, 15), 4_000)
    closed(conn, org, "Nov lost", "lost", date(2026, 11, 20), 3_000)
    closed(conn, org, "Aug lost", "lost", date(2026, 8, 5), 1_000)
    closed(conn, org, "Jan lost", "lost", date(2026, 1, 10), 2_000)
    return org


def test_range_months():
    assert range_months("3m", TODAY) == [(2026, 10), (2026, 11), (2026, 12)]
    assert range_months("6m", date(2026, 2, 14)) == [
        (2025, 9),
        (2025, 10),
        (2025, 11),
        (2025, 12),
        (2026, 1),
        (2026, 2),
    ]
    assert len(range_months("12m", TODAY)) == 12
    assert range_months("ytd", TODAY)[0] == (2026, 1)


def test_this_year_in_january_has_one_month():
    assert range_months("ytd", date(2027, 1, 5)) == [(2027, 1)]


@pytest.mark.parametrize(
    "range_key, revenue, won, lost, win_rate, prev_revenue, prev_won, prev_rate, change, points",
    [
        ("3m", 30_000, 2, 1, 0.6667, 5_000, 1, 0.5, 5.0, 16.7),
        ("6m", 35_000, 3, 2, 0.6, 7_000, 1, 0.5, 4.0, 10.0),
        ("12m", 42_000, 4, 3, 0.5714, 4_000, 1, 1.0, 9.5, -42.9),
        ("ytd", 42_000, 4, 3, 0.5714, 4_000, 1, 1.0, 9.5, -42.9),
    ],
)
def test_figures_for_each_range(
    conn, closed_deals, range_key, revenue, won, lost, win_rate, prev_revenue, prev_won, prev_rate, change, points
):
    d = dashboard(conn, range_key, TODAY)
    assert d["revenue_won_cents"] == revenue * 100
    assert d["deals_won"] == won
    assert d["deals_lost"] == lost
    assert d["win_rate"] == win_rate
    assert d["previous_revenue_won_cents"] == prev_revenue * 100
    assert d["previous_deals_won"] == prev_won
    assert d["deals_won_change"] == won - prev_won
    assert d["previous_win_rate"] == prev_rate
    assert d["revenue_change"] == change
    assert d["win_rate_change_points"] == points


def test_monthly_series_lists_every_month_with_zeros(conn, closed_deals):
    months = dashboard(conn, "6m", TODAY)["months"]
    assert [m["month"] for m in months] == ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]
    assert [m["revenue_won_cents"] for m in months] == [500_000, 0, 0, 0, 2_000_000, 1_000_000]
    assert [m["won"] for m in months] == [1, 0, 0, 0, 1, 1]
    assert [m["lost"] for m in months] == [0, 1, 0, 0, 1, 0]


def test_an_empty_database_gives_none_not_an_error(conn):
    d = dashboard(conn, "6m", TODAY)
    assert d["revenue_won_cents"] == 0
    assert d["win_rate"] is None
    assert d["revenue_change"] is None
    assert d["win_rate_change_points"] is None
    assert len(d["months"]) == 6 and all(m["won"] == 0 for m in d["months"])
    assert all(step["count"] == 0 for step in d["funnel"])
    assert all(step["carried_on"] is None for step in d["funnel"])
    assert d["pipeline"]["value_cents"] == 0 and d["pipeline"]["count"] == 0
    assert d["follow_ups"] == [] and d["recent_activity"] == []


def test_a_zero_previous_period_gives_no_change(conn):
    org = make_org(conn)
    closed(conn, org, "Only now", "won", date(2026, 11, 2), 1_000)
    d = dashboard(conn, "3m", TODAY)
    assert d["revenue_change"] is None
    assert d["win_rate"] == 1.0
    assert d["win_rate_change_points"] is None
    assert d["deals_won_change"] == 1


def _created(conn, deal_id, when):
    conn.execute(deals.update().where(deals.c.id == deal_id).values(created_at=when))


def test_funnel_counts_deals_that_skipped_a_stage(conn):
    org = make_org(conn)
    a = make_deal(conn, name="A", organization_id=org, stage="new", value_cents=100)
    stages.move_deal(conn, a, "qualified")
    stages.move_deal(conn, a, "proposal")
    b = make_deal(conn, name="B, created in Proposal", organization_id=org, stage="proposal", value_cents=200)
    c = make_deal(conn, name="C, New straight to Won", organization_id=org, stage="new", value_cents=300)
    stages.move_deal(conn, c, "won")
    d = make_deal(conn, name="D, lost from Qualified", organization_id=org, stage="qualified", value_cents=50)
    stages.move_deal(conn, d, "lost")
    e = make_deal(conn, name="E, created before the range", organization_id=org, stage="won", value_cents=999)
    for deal_id in (a, b, c, d):
        _created(conn, deal_id, datetime(2026, 10, 5, 10))
    _created(conn, e, datetime(2026, 1, 5, 10))

    steps = {s["stage"]: s for s in dashboard(conn, "6m", TODAY)["funnel"]}
    assert [s for s in steps] == ["new", "qualified", "proposal", "negotiation", "won"]
    assert (steps["new"]["count"], steps["new"]["value_cents"]) == (4, 650)
    assert (steps["qualified"]["count"], steps["qualified"]["value_cents"]) == (4, 650)
    assert (steps["proposal"]["count"], steps["proposal"]["value_cents"]) == (3, 600)
    assert (steps["negotiation"]["count"], steps["negotiation"]["value_cents"]) == (1, 300)
    assert (steps["won"]["count"], steps["won"]["value_cents"]) == (1, 300)
    assert steps["new"]["carried_on"] is None
    assert steps["qualified"]["carried_on"] == 1.0
    assert steps["proposal"]["carried_on"] == 0.9231
    assert steps["negotiation"]["carried_on"] == 0.5
    assert steps["won"]["carried_on"] == 1.0
    values = [s["value_cents"] for s in steps.values()]
    assert values == sorted(values, reverse=True)  # it always narrows


@pytest.fixture
def mexico_city_time(monkeypatch):
    """This computer's time zone set to UTC-6 (Mexico City has no daylight saving time)."""
    if not hasattr(time, "tzset"):
        pytest.skip("time.tzset isn't available on this system")
    monkeypatch.setenv("TZ", "America/Mexico_City")
    time.tzset()
    yield
    monkeypatch.undo()
    time.tzset()


def test_funnel_months_follow_the_local_day_not_utc(conn, mexico_city_time):
    """created_at is stored in UTC; the range's months are this computer's (Risk 14)."""
    org = make_org(conn)
    june = make_deal(conn, name="June 30, 9 PM local", organization_id=org, value_cents=100)
    _created(conn, june, datetime(2026, 7, 1, 3, 0))  # UTC: already July
    december = make_deal(conn, name="Dec 31, 9 PM local", organization_id=org, value_cents=200)
    _created(conn, december, datetime(2027, 1, 1, 3, 0))  # UTC: already next year

    steps = {s["stage"]: s for s in dashboard(conn, "6m", TODAY)["funnel"]}  # July to December
    assert (steps["new"]["count"], steps["new"]["value_cents"]) == (1, 200)


def test_open_pipeline_ignores_the_range(conn):
    org = make_org(conn)
    make_deal(conn, name="N", organization_id=org, stage="new", value_cents=1_000_00)
    make_deal(conn, name="P", organization_id=org, stage="proposal", value_cents=3_000_00)
    make_deal(conn, name="P2", organization_id=org, stage="proposal", value_cents=1_000_00, probability=40)
    make_deal(conn, name="W", organization_id=org, stage="won", value_cents=9_999_00)
    for range_key in ("3m", "12m"):
        pipe = dashboard(conn, range_key, TODAY)["pipeline"]
        assert pipe["count"] == 3
        assert pipe["value_cents"] == 5_000_00
        # 1000 x 10% + 3000 x 50% + 1000 x 40%
        assert pipe["expected_cents"] == 2_000_00
        proposal = next(s for s in pipe["stages"] if s["stage"] == "proposal")
        assert (proposal["count"], proposal["value_cents"], proposal["expected_cents"]) == (2, 4_000_00, 1_900_00)


def test_follow_ups_and_recent_activity_are_on_the_dashboard(conn):
    person = make_contact(conn, "Dana Whitfield")
    make_activity(conn, "Call about renewal", contact_id=person, follow_up_date=date(2026, 11, 27))
    make_activity(conn, "Demo", contact_id=person, follow_up_date=date(2026, 12, 3))
    make_activity(conn, "Done already", contact_id=person, follow_up_date=date(2026, 11, 1), follow_up_done=True)
    d = dashboard(conn, "6m", TODAY)
    assert [(f["description"], f["overdue"]) for f in d["follow_ups"]] == [
        ("Call about renewal", True),
        ("Demo", False),
    ]
    assert len(d["recent_activity"]) == 3
