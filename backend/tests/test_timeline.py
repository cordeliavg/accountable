"""R17-R21: timelines, deal activity on the contact, and follow-ups."""

from datetime import date, datetime

from conftest import TODAY, make_activity, make_contact, make_deal, make_org

from accountable.rules import stages, timeline


def _setup(conn):
    org = make_org(conn, "Halden Logistics")
    marcus = make_contact(conn, "Marcus Lee", organization_id=org)
    deal_id = make_deal(conn, name="Route planning", organization_id=org, stage="proposal", main_contact_id=marcus)
    return org, marcus, deal_id


def test_newest_first(conn):
    _, marcus, _ = _setup(conn)
    make_activity(conn, "Older", contact_id=marcus, occurred_at=datetime(2026, 11, 1, 9))
    make_activity(conn, "Newer", contact_id=marcus, occurred_at=datetime(2026, 11, 20, 9))
    make_activity(conn, "Middle", contact_id=marcus, occurred_at=datetime(2026, 11, 10, 9))
    texts = [e["description"] for e in timeline.contact_timeline(conn, marcus)]
    assert texts == ["Newer", "Middle", "Older"]


def test_deal_activity_shows_on_the_contact_when_the_box_is_ticked(conn):
    _, marcus, deal_id = _setup(conn)
    make_activity(conn, "Called about pricing", kind="call", deal_id=deal_id, also_on_contact=True)
    [entry] = timeline.contact_timeline(conn, marcus)
    assert entry["description"] == "Called about pricing"
    assert entry["deal"]["id"] == deal_id
    assert [e["description"] for e in timeline.deal_timeline(conn, deal_id)] == ["Called about pricing"]


def test_deal_activity_stays_off_the_contact_when_the_box_is_unticked(conn):
    _, marcus, deal_id = _setup(conn)
    make_activity(conn, "Internal note", deal_id=deal_id, also_on_contact=False)
    assert timeline.contact_timeline(conn, marcus) == []
    assert [e["description"] for e in timeline.deal_timeline(conn, deal_id)] == ["Internal note"]


def test_show_deal_activity_off_hides_deal_entries(conn):
    _, marcus, deal_id = _setup(conn)
    make_activity(conn, "On the deal", deal_id=deal_id)
    make_activity(conn, "Just the contact", contact_id=marcus)
    assert {e["description"] for e in timeline.contact_timeline(conn, marcus, deal_activity=True)} == {
        "On the deal",
        "Just the contact",
    }
    assert [e["description"] for e in timeline.contact_timeline(conn, marcus, deal_activity=False)] == [
        "Just the contact"
    ]


def test_changing_the_main_contact_leaves_past_activities_where_they_were(conn):
    org, marcus, deal_id = _setup(conn)
    priya = make_contact(conn, "Priya Raman", organization_id=org)
    make_activity(conn, "Met Marcus", deal_id=deal_id)
    stages.update_deal(conn, deal_id, {"main_contact_id": priya}, by=None)
    make_activity(conn, "Met Priya", deal_id=deal_id)
    assert [e["description"] for e in timeline.contact_timeline(conn, marcus)] == ["Met Marcus"]
    assert [e["description"] for e in timeline.contact_timeline(conn, priya)] == ["Met Priya"]


def test_stage_changes_are_on_the_deal_timeline_as_data(conn):
    _, _, deal_id = _setup(conn)
    stages.move_deal(conn, deal_id, "negotiation", by=None)
    [entry] = timeline.deal_timeline(conn, deal_id)
    assert entry["kind"] == "stage_change"
    assert entry["details"] == {"from": "proposal", "to": "negotiation"}
    assert entry["occurred_at"].endswith("Z")


def test_recent_activity_is_the_last_ten_of_any_kind(conn):
    _, marcus, deal_id = _setup(conn)
    for i in range(12):
        make_activity(conn, f"Note {i}", contact_id=marcus, occurred_at=datetime(2026, 11, 1 + i, 9))
    stages.move_deal(conn, deal_id, "won", by=None)  # a stage change and a status change, now
    recent = timeline.recent_activity(conn)
    assert len(recent) == 10
    assert {recent[0]["kind"], recent[1]["kind"]} == {"stage_change", "status_change"}
    assert recent[2]["description"] == "Note 11"


def test_follow_ups_overdue_first_then_by_date_without_done_ones(conn):
    _, marcus, _ = _setup(conn)
    make_activity(conn, "Later", contact_id=marcus, follow_up_date=date(2026, 12, 20))
    make_activity(conn, "Soon", contact_id=marcus, follow_up_date=date(2026, 12, 3))
    make_activity(conn, "Due today", contact_id=marcus, follow_up_date=TODAY)
    make_activity(conn, "Late", contact_id=marcus, follow_up_date=date(2026, 11, 20))
    make_activity(conn, "Very late", contact_id=marcus, follow_up_date=date(2026, 11, 2))
    make_activity(conn, "Done", contact_id=marcus, follow_up_date=date(2026, 11, 1), follow_up_done=True)
    make_activity(conn, "No follow-up", contact_id=marcus)
    items = timeline.follow_ups(conn, TODAY)
    assert [(i["description"], i["overdue"]) for i in items] == [
        ("Very late", True),
        ("Late", True),
        ("Due today", False),
        ("Soon", False),
        ("Later", False),
    ]
