"""R23-R27, R31, R41 and Risks 2 and 3: every change of stage."""

from datetime import date

import pytest
from conftest import TODAY, make_contact, make_deal, make_org
from helpers import column_ids, contact, deal, entries

from accountable import records
from accountable.errors import ValidationFailed
from accountable.rules import stages


@pytest.mark.parametrize(
    "stage, probability",
    [("new", 10), ("qualified", 25), ("proposal", 50), ("negotiation", 75), ("won", 100), ("lost", 0)],
)
def test_default_probabilities(conn, stage, probability):
    deal_id = make_deal(conn, stage=stage)
    assert deal(conn, deal_id)["probability"] == probability
    assert stages.default_probability(stage) == probability


def test_hand_set_probability_is_kept_until_the_stage_changes(conn):
    deal_id = make_deal(conn, stage="qualified")
    stages.update_deal(conn, deal_id, {"probability": 40}, by=None)
    assert deal(conn, deal_id)["probability"] == 40
    stages.update_deal(conn, deal_id, {"name": "Renamed"}, by=None)
    assert deal(conn, deal_id)["probability"] == 40
    stages.move_deal(conn, deal_id, "proposal", by=None)
    assert deal(conn, deal_id)["probability"] == 50


def test_created_with_a_typed_probability(conn):
    deal_id = make_deal(conn, stage="new", probability=33)
    assert deal(conn, deal_id)["probability"] == 33


def test_stage_and_probability_changed_in_the_same_edit_keeps_the_typed_one(conn):
    deal_id = make_deal(conn, stage="new")
    stages.update_deal(conn, deal_id, {"stage": "proposal", "probability": 60}, by=None)
    assert deal(conn, deal_id)["probability"] == 60


def test_stage_change_with_the_old_probability_sent_takes_the_default(conn):
    deal_id = make_deal(conn, stage="new")
    stages.update_deal(conn, deal_id, {"stage": "proposal", "probability": 10}, by=None)
    assert deal(conn, deal_id)["probability"] == 50


@pytest.mark.parametrize("stage, probability", [("won", 100), ("lost", 0)])
def test_won_and_lost_always_have_fixed_probabilities(conn, stage, probability):
    deal_id = make_deal(conn, stage="proposal")
    stages.update_deal(conn, deal_id, {"stage": stage, "probability": 40}, by=None)
    assert deal(conn, deal_id)["probability"] == probability
    stages.update_deal(conn, deal_id, {"probability": 40}, by=None)
    assert deal(conn, deal_id)["probability"] == probability
    created = make_deal(conn, name="Created closed", stage=stage, probability=40)
    assert deal(conn, created)["probability"] == probability


def test_a_move_adds_a_stage_change_entry(conn):
    deal_id = make_deal(conn, stage="proposal")
    stages.move_deal(conn, deal_id, "negotiation", by=None)
    [entry] = entries(conn, "stage_change", deal_id=deal_id)
    assert entry["details"] == {"from": "proposal", "to": "negotiation"}
    assert entry["description"] is None


def test_an_edit_adds_a_stage_change_entry(conn):
    deal_id = make_deal(conn, stage="new")
    stages.update_deal(conn, deal_id, {"stage": "qualified"}, by=None)
    [entry] = entries(conn, "stage_change", deal_id=deal_id)
    assert entry["details"] == {"from": "new", "to": "qualified"}


def test_no_entry_when_the_stage_is_unchanged(conn):
    deal_id = make_deal(conn, stage="new")
    stages.update_deal(conn, deal_id, {"stage": "new", "name": "Same stage"}, by=None)
    stages.move_deal(conn, deal_id, "new", by=None)
    assert entries(conn, "stage_change", deal_id=deal_id) == []


@pytest.mark.parametrize("stage", ["won", "lost"])
def test_won_or_lost_sets_the_close_date_to_today(conn, stage):
    deal_id = make_deal(conn, stage="negotiation", close_date=date(2027, 2, 1))
    stages.move_deal(conn, deal_id, stage, by=None)
    assert deal(conn, deal_id)["close_date"] == TODAY


def test_close_date_typed_in_the_same_edit_as_won_is_kept(conn):
    deal_id = make_deal(conn, stage="negotiation", close_date=date(2027, 2, 1))
    stages.update_deal(conn, deal_id, {"stage": "won", "close_date": date(2026, 11, 28)}, by=None)
    assert deal(conn, deal_id)["close_date"] == date(2026, 11, 28)


def test_the_close_date_of_a_won_deal_can_still_be_edited(conn):
    deal_id = make_deal(conn, stage="negotiation")
    stages.move_deal(conn, deal_id, "won", by=None)
    stages.update_deal(conn, deal_id, {"close_date": date(2026, 11, 30)}, by=None)
    assert deal(conn, deal_id)["close_date"] == date(2026, 11, 30)


@pytest.mark.parametrize("stage", ["won", "lost"])
def test_a_won_or_lost_deal_cant_lose_its_close_date(conn, stage):
    # Review 2026-12-03: a closed deal with no close date dropped out of the board and
    # every dashboard figure, which all go by the close date (R25, R37, R39).
    deal_id = make_deal(conn, stage="negotiation")
    stages.move_deal(conn, deal_id, stage, by=None)
    with pytest.raises(ValidationFailed) as caught:
        stages.update_deal(conn, deal_id, {"close_date": None}, by=None)
    assert set(caught.value.fields) == {"close_date"}
    assert deal(conn, deal_id)["close_date"] == TODAY


def test_moving_to_won_in_an_edit_with_no_close_date_still_gives_today(conn):
    deal_id = make_deal(conn, stage="negotiation")
    stages.update_deal(conn, deal_id, {"stage": "won", "close_date": None}, by=None)
    assert deal(conn, deal_id)["close_date"] == TODAY


def test_won_makes_the_main_contact_a_customer(conn):
    org = make_org(conn)
    person = make_contact(conn, "Rosa Iglesias", organization_id=org, status="qualified")
    deal_id = make_deal(conn, name="Fleet pilot", organization_id=org, stage="negotiation", main_contact_id=person)
    stages.move_deal(conn, deal_id, "won", by=None)
    assert contact(conn, person)["status"] == "customer"
    [entry] = entries(conn, "status_change", contact_id=person)
    assert entry["details"] == {"from": "qualified", "to": "customer", "deal_id": deal_id, "deal_name": "Fleet pilot"}
    assert entry["deal_id"] is None  # it belongs to the contact's timeline


def test_won_adds_no_status_entry_for_an_existing_customer(conn):
    person = make_contact(conn, status="customer")
    deal_id = make_deal(conn, stage="proposal", main_contact_id=person)
    stages.move_deal(conn, deal_id, "won", by=None)
    assert entries(conn, "status_change", contact_id=person) == []


def test_won_with_no_main_contact_changes_no_contact(conn):
    deal_id = make_deal(conn, stage="proposal")
    stages.move_deal(conn, deal_id, "won", by=None)
    assert entries(conn, "status_change") == []


def test_lost_does_not_change_the_contact(conn):
    person = make_contact(conn, status="lead")
    deal_id = make_deal(conn, stage="proposal", main_contact_id=person)
    stages.move_deal(conn, deal_id, "lost", by=None)
    assert contact(conn, person)["status"] == "lead"


def test_reopening_keeps_the_close_date_and_the_customer_status(conn, fixed_clock):
    person = make_contact(conn, status="lead")
    deal_id = make_deal(conn, stage="negotiation", main_contact_id=person)
    stages.move_deal(conn, deal_id, "won", by=None)
    fixed_clock.today = date(2026, 12, 10)
    stages.move_deal(conn, deal_id, "proposal", by=None)
    row = deal(conn, deal_id)
    assert row["close_date"] == TODAY
    assert row["probability"] == 50
    assert contact(conn, person)["status"] == "customer"
    assert [e["details"] for e in entries(conn, "stage_change", deal_id=deal_id)] == [
        {"from": "negotiation", "to": "won"},
        {"from": "won", "to": "proposal"},
    ]


def test_a_deal_created_at_won(conn):
    person = make_contact(conn, status="lead")
    deal_id = make_deal(conn, name="Booking engine", stage="won", main_contact_id=person)
    row = deal(conn, deal_id)
    assert row["close_date"] == TODAY
    assert row["probability"] == 100
    assert [e["details"] for e in entries(conn, "stage_change", deal_id=deal_id)] == [{"from": None, "to": "won"}]
    assert contact(conn, person)["status"] == "customer"


def test_a_deal_created_at_lost_keeps_a_given_close_date(conn):
    deal_id = make_deal(conn, stage="lost", close_date=date(2026, 11, 3))
    assert deal(conn, deal_id)["close_date"] == date(2026, 11, 3)
    assert [e["details"] for e in entries(conn, "stage_change", deal_id=deal_id)] == [{"from": None, "to": "lost"}]


def test_a_deal_created_in_an_open_stage_has_no_entry(conn):
    deal_id = make_deal(conn, stage="qualified")
    assert entries(conn, "stage_change", deal_id=deal_id) == []


def test_new_deals_go_to_the_top_of_their_column(conn):
    org = make_org(conn)
    first = make_deal(conn, name="First", organization_id=org, stage="proposal")
    second = make_deal(conn, name="Second", organization_id=org, stage="proposal")
    assert column_ids(conn, "proposal") == [second, first]


def test_an_edit_that_changes_the_stage_sends_the_deal_to_the_top(conn):
    org = make_org(conn)
    a = make_deal(conn, name="A", organization_id=org, stage="negotiation")
    b = make_deal(conn, name="B", organization_id=org, stage="negotiation")
    moving = make_deal(conn, name="Moving", organization_id=org, stage="proposal")
    stages.update_deal(conn, moving, {"stage": "negotiation"}, by=None)
    assert column_ids(conn, "negotiation") == [moving, b, a]


def test_an_edit_that_keeps_the_stage_keeps_the_place(conn):
    org = make_org(conn)
    a = make_deal(conn, name="A", organization_id=org, stage="new")
    b = make_deal(conn, name="B", organization_id=org, stage="new")
    stages.update_deal(conn, a, {"name": "A renamed"}, by=None)
    assert column_ids(conn, "new") == [b, a]


def test_a_deal_needs_an_organization(conn):
    with pytest.raises(ValidationFailed) as err:
        stages.create_deal(conn, name="X", organization_id=None, value_cents=1, stage="new", by=None)
    assert "organization_id" in err.value.fields


def test_a_deal_without_an_organization_must_get_one_when_edited(conn):
    org = make_org(conn)
    deal_id = make_deal(conn, organization_id=org)
    conn.execute(stages.deals.update().where(stages.deals.c.id == deal_id).values(organization_id=None))
    with pytest.raises(ValidationFailed) as err:
        stages.update_deal(conn, deal_id, {"name": "Still none"}, by=None)
    assert err.value.fields == {"organization_id": "Choose an organization"}
    stages.update_deal(conn, deal_id, {"name": "Fixed", "organization_id": org}, by=None)
    assert deal(conn, deal_id)["organization_id"] == org


def test_unknown_stage_is_refused(conn):
    deal_id = make_deal(conn)
    with pytest.raises(ValidationFailed):
        stages.move_deal(conn, deal_id, "archived", by=None)


def test_a_contact_status_edit_adds_a_status_entry(conn):
    person = make_contact(conn, status="lead")
    records.update_contact(conn, person, {"status": "qualified"}, by=None)
    [entry] = entries(conn, "status_change", contact_id=person)
    assert entry["details"] == {"from": "lead", "to": "qualified"}
