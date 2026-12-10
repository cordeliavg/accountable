"""R59 (and R22, R38): GET /api/follow-ups, the follow-ups not done, as a list the Copilot pages.

Today is Wednesday, December 2, 2026 (conftest).
"""

from datetime import date

import pytest
from conftest import error_of, make_activity, make_contact, make_deal


@pytest.fixture
def follow_ups(engine):
    with engine.begin() as conn:
        maria = make_contact(conn, "Maria Diaz")
        deal = make_deal(conn, "Atlas renewal")
        make_activity(conn, "Call Maria back", kind="call", contact_id=maria, follow_up_date=date(2026, 11, 25))
        make_activity(conn, "Send the quote", deal_id=deal, follow_up_date=date(2026, 11, 30))
        make_activity(conn, "Due today", contact_id=maria, follow_up_date=date(2026, 12, 2))
        make_activity(conn, "Due Dec 10", contact_id=maria, follow_up_date=date(2026, 12, 10))
        make_activity(conn, "Due Dec 20", deal_id=deal, follow_up_date=date(2026, 12, 20))
        make_activity(conn, "Done already", contact_id=maria, follow_up_date=date(2026, 11, 20), follow_up_done=True)
        make_activity(conn, "No follow-up", contact_id=maria)


def listed(client, **params):
    response = client.get("/api/follow-ups", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def descriptions(page):
    return [item["description"] for item in page["items"]]


def test_every_follow_up_not_done_overdue_first_then_by_date(client, follow_ups):
    page = listed(client)
    assert descriptions(page) == ["Call Maria back", "Send the quote", "Due today", "Due Dec 10", "Due Dec 20"]
    assert [item["overdue"] for item in page["items"]] == [True, True, False, False, False]
    assert (page["total"], page["page"], page["page_size"]) == (5, 1, 25)


def test_overdue_only(client, follow_ups):
    assert descriptions(listed(client, overdue="true")) == ["Call Maria back", "Send the quote"]


def test_due_between_two_dates_both_included(client, follow_ups):
    assert descriptions(listed(client, due_from="2026-12-02", due_to="2026-12-10")) == ["Due today", "Due Dec 10"]
    assert descriptions(listed(client, due_from="2026-12-10")) == ["Due Dec 10", "Due Dec 20"]
    assert descriptions(listed(client, due_to="2026-11-25")) == ["Call Maria back"]


def test_paging_and_the_total(client, follow_ups):
    page = listed(client, page=2, page_size=2)
    assert descriptions(page) == ["Due today", "Due Dec 10"]
    assert page["total"] == 5


def test_each_names_the_record_it_belongs_to(client, follow_ups):
    first, second = listed(client)["items"][:2]
    assert first["contact"]["name"] == "Maria Diaz" and first["deal"] is None
    assert second["deal"]["name"] == "Atlas renewal"
    assert first["kind"] == "call" and first["follow_up_date"] == "2026-11-25"


def test_a_bad_date_is_refused_with_a_field_error(client):
    response = client.get("/api/follow-ups", params={"due_from": "next week"})
    assert response.status_code == 422
    assert error_of(response)["fields"] == {"due_from": "Enter a date, such as 2026-12-01"}


def test_the_dashboards_follow_ups_are_unchanged(client, follow_ups):
    dashboard = client.get("/api/dashboard").json()["follow_ups"]
    assert dashboard == listed(client, page_size=100)["items"]
    assert [item["description"] for item in dashboard] == descriptions(listed(client))
    assert set(dashboard[0]) == {
        "id",
        "kind",
        "description",
        "details",
        "contact",
        "deal",
        "occurred_at",
        "follow_up_date",
        "follow_up_done",
        "overdue",
        "created_at",
        "updated_at",
        "created_by",
        "updated_by",
    }
