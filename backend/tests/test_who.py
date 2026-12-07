"""R49: every organization, contact, deal and activity keeps who added it and who last changed
it, through the API, including the changes a rule makes because of someone's save."""

import pytest
from conftest import headers_for

from accountable.auth.standin import ANA, LUIS, SAM

BY_ANA = {"id": ANA.id, "name": "Ana Ruiz"}
BY_LUIS = {"id": LUIS.id, "name": "Luis Ortega"}


@pytest.fixture
def luis(client):
    """Headers that send a request as Luis; the client itself is Ana."""
    return headers_for(client.app, LUIS)


def add(client, path, body, headers=None):
    response = client.post(path, json=body, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def who(record):
    return record["created_by"], record["updated_by"]


def test_an_organization_added_by_ana_and_changed_by_luis(client, luis):
    org = add(client, "/api/organizations", {"name": "Acme"})
    assert who(org) == (BY_ANA, BY_ANA)
    edited = client.patch(f"/api/organizations/{org['id']}", json={"industry": "Retail"}, headers=luis).json()
    assert who(edited) == (BY_ANA, BY_LUIS)
    assert who(client.get(f"/api/organizations/{org['id']}").json()) == (BY_ANA, BY_LUIS)


def test_a_contact_and_its_status_change_entry(client, luis):
    contact = add(client, "/api/contacts", {"name": "Priya Shah"})
    assert who(contact) == (BY_ANA, BY_ANA)
    edited = client.patch(f"/api/contacts/{contact['id']}", json={"status": "qualified"}, headers=luis).json()
    assert who(edited) == (BY_ANA, BY_LUIS)
    entry = edited["timeline"][0]
    assert entry["kind"] == "status_change" and entry["created_by"] == BY_LUIS


def test_a_note_and_its_edit(client, luis):
    contact = add(client, "/api/contacts", {"name": "Priya Shah"})
    note = add(client, "/api/activities", {"kind": "note", "description": "Met", "contact_id": contact["id"]}, luis)
    assert who(note) == (BY_LUIS, BY_LUIS)
    edited = client.patch(f"/api/activities/{note['id']}", json={"follow_up_done": True}).json()
    assert who(edited) == (BY_LUIS, BY_ANA)
    timeline = client.get(f"/api/contacts/{contact['id']}").json()["timeline"]
    assert timeline[0]["created_by"] == BY_LUIS


def test_a_move_on_the_board_and_a_win(client, luis):
    """Luis's win changes the deal and makes Ana's contact a customer: both say Luis."""
    org = add(client, "/api/organizations", {"name": "Acme"})
    contact = add(client, "/api/contacts", {"name": "Priya Shah", "organization_id": org["id"]})
    body = {"name": "Big deal", "organization_id": org["id"], "main_contact_id": contact["id"]}
    deal = add(client, "/api/deals", {**body, "stage": "new", "value_cents": 100_00})
    assert who(deal) == (BY_ANA, BY_ANA)

    moved = client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won"}, headers=luis).json()
    assert who(moved) == (BY_ANA, BY_LUIS)
    stage_entry = client.get(f"/api/deals/{deal['id']}").json()["timeline"][0]
    assert stage_entry["kind"] == "stage_change" and stage_entry["created_by"] == BY_LUIS

    customer = client.get(f"/api/contacts/{contact['id']}").json()
    assert customer["status"] == "customer"
    assert who(customer) == (BY_ANA, BY_LUIS)
    status_entry = next(e for e in customer["timeline"] if e["kind"] == "status_change")
    assert status_entry["created_by"] == BY_LUIS


def test_a_place_change_in_the_same_column_counts_as_a_change(client, luis):
    org = add(client, "/api/organizations", {"name": "Acme"})
    a = add(client, "/api/deals", {"name": "A", "organization_id": org["id"], "stage": "new", "value_cents": 1})
    b = add(client, "/api/deals", {"name": "B", "organization_id": org["id"], "stage": "new", "value_cents": 1})
    moved = client.post(f"/api/deals/{a['id']}/move", json={"stage": "new", "after_id": b["id"]}, headers=luis)
    assert who(moved.json()) == (BY_ANA, BY_LUIS)


def test_delete_only_this_record_changes_the_kept_records(client, luis):
    org = add(client, "/api/organizations", {"name": "Acme"})
    contact = add(client, "/api/contacts", {"name": "Priya Shah", "organization_id": org["id"]})
    deal = add(client, "/api/deals", {"name": "D", "organization_id": org["id"], "stage": "new", "value_cents": 1})
    response = client.post(f"/api/organizations/{org['id']}/delete", json={"mode": "only"}, headers=luis)
    assert response.status_code == 200, response.text
    assert who(client.get(f"/api/contacts/{contact['id']}").json()) == (BY_ANA, BY_LUIS)
    assert who(client.get(f"/api/deals/{deal['id']}").json()) == (BY_ANA, BY_LUIS)


def test_the_board_and_lists_carry_who_too(client):
    org = add(client, "/api/organizations", {"name": "Acme"})
    add(client, "/api/deals", {"name": "D", "organization_id": org["id"], "stage": "new", "value_cents": 1})
    card = client.get("/api/pipeline").json()["columns"][0]["deals"][0]
    assert who(card) == (BY_ANA, BY_ANA)
    assert who(client.get("/api/deals").json()["items"][0]) == (BY_ANA, BY_ANA)


def test_someone_with_no_display_name_is_shown_by_email(client):
    org = add(client, "/api/organizations", {"name": "Acme"}, headers_for(client.app, SAM))
    assert org["created_by"] == {"id": SAM.id, "name": "sam@example.com"}


def test_sample_data_has_no_person(seeded_client):
    org = seeded_client.get("/api/organizations").json()["items"][0]
    detail = seeded_client.get(f"/api/organizations/{org['id']}").json()
    assert who(detail) == (None, None)
    deal = seeded_client.get("/api/deals").json()["items"][0]
    assert who(deal) == (None, None)
    assert all(e["created_by"] is None for e in seeded_client.get(f"/api/deals/{deal['id']}").json()["timeline"])
