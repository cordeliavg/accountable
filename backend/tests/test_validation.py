"""R12-R15, Concern 1: required fields and checks, each error naming its field."""

import pytest
from conftest import error_of


def test_organization_needs_a_name(client):
    response = client.post("/api/organizations", json={"name": "  ", "website": "acme.example"})
    assert response.status_code == 422
    err = error_of(response)
    assert err["code"] == "validation_error"
    assert err["fields"] == {"name": "Enter a name"}
    assert err["message"] == "Enter a name"


def test_contact_needs_a_name(client):
    err = error_of(client.post("/api/contacts", json={"email": "ana@example.com"}))
    assert err["fields"] == {"name": "Enter a name"}


@pytest.mark.parametrize("email", ["not-an-email", "ana@", "@example.com", "ana example.com"])
def test_contact_email_must_be_valid(client, email):
    response = client.post("/api/contacts", json={"name": "Ana", "email": email})
    assert response.status_code == 422
    assert set(error_of(response)["fields"]) == {"email"}


def test_contact_empty_email_is_no_email(client):
    response = client.post("/api/contacts", json={"name": "Ana", "email": ""})
    assert response.status_code == 201
    assert response.json()["email"] is None


def test_contact_status_must_be_known(client):
    err = error_of(client.post("/api/contacts", json={"name": "Ana", "status": "vip"}))
    assert err["fields"] == {"status": "Choose lead, qualified or customer"}


def test_deal_lists_every_missing_field_at_once(client):
    err = error_of(client.post("/api/deals", json={}))
    assert err["fields"] == {
        "name": "Enter a name",
        "organization_id": "Choose an organization",
        "value_cents": "Enter a value",
        "stage": "Choose a stage",
    }


@pytest.fixture
def org_id(client):
    return client.post("/api/organizations", json={"name": "Acme"}).json()["id"]


def test_deal_value_below_zero(client, org_id):
    err = error_of(
        client.post("/api/deals", json={"name": "D", "organization_id": org_id, "stage": "new", "value_cents": -1})
    )
    assert set(err["fields"]) == {"value_cents"}


def test_deal_value_must_be_whole_cents(client, org_id):
    err = error_of(
        client.post("/api/deals", json={"name": "D", "organization_id": org_id, "stage": "new", "value_cents": 10.5})
    )
    assert set(err["fields"]) == {"value_cents"}


@pytest.mark.parametrize("probability", [-1, 101, 50.5, "high"])
def test_probability_from_0_to_100(client, org_id, probability):
    body = {"name": "D", "organization_id": org_id, "stage": "new", "value_cents": 100, "probability": probability}
    err = error_of(client.post("/api/deals", json=body))
    assert err["fields"] == {"probability": "Enter a whole number from 0 to 100"}


def test_deal_stage_must_be_known(client, org_id):
    err = error_of(
        client.post("/api/deals", json={"name": "D", "organization_id": org_id, "stage": "maybe", "value_cents": 1})
    )
    assert err["fields"] == {"stage": "Choose a stage"}


def test_deal_organization_must_exist(client):
    err = error_of(
        client.post("/api/deals", json={"name": "D", "organization_id": 999, "stage": "new", "value_cents": 1})
    )
    assert err["fields"] == {"organization_id": "That organization doesn't exist"}


def test_deal_with_no_organization_cant_be_saved_until_it_has_one(client, org_id):
    deal = client.post(
        "/api/deals", json={"name": "D", "organization_id": org_id, "stage": "new", "value_cents": 100}
    ).json()
    client.post(f"/api/organizations/{org_id}/delete", json={"mode": "only"})
    assert client.get(f"/api/deals/{deal['id']}").json()["organization"] is None
    err = error_of(client.patch(f"/api/deals/{deal['id']}", json={"name": "Still none"}))
    assert err["fields"] == {"organization_id": "Choose an organization"}
    new_org = client.post("/api/organizations", json={"name": "New home"}).json()["id"]
    response = client.patch(f"/api/deals/{deal['id']}", json={"organization_id": new_org})
    assert response.status_code == 200
    assert response.json()["organization"]["name"] == "New home"


def test_an_edit_cant_blank_a_required_field(client, org_id):
    err = error_of(client.patch(f"/api/organizations/{org_id}", json={"name": ""}))
    assert err["fields"] == {"name": "Enter a name"}


def test_activity_needs_type_description_and_a_link(client):
    err = error_of(client.post("/api/activities", json={}))
    assert err["fields"] == {"kind": "Choose note, call or email", "description": "Enter a description"}
    err = error_of(client.post("/api/activities", json={"kind": "note", "description": "Hello"}))
    assert err["fields"] == {"contact_id": "Choose a contact or a deal"}
    err = error_of(client.post("/api/activities", json={"kind": "meeting", "description": "Hi", "contact_id": 1}))
    assert err["fields"] == {"kind": "Choose note, call or email"}


def test_activity_dates(client):
    contact = client.post("/api/contacts", json={"name": "Ana"}).json()
    err = error_of(
        client.post(
            "/api/activities",
            json={"kind": "note", "description": "x", "contact_id": contact["id"], "follow_up_date": "soon"},
        )
    )
    assert err["fields"] == {"follow_up_date": "Enter a date"}


def test_a_won_deal_cant_be_saved_without_a_close_date(client, org_id):
    deal = client.post(
        "/api/deals", json={"name": "Closed", "organization_id": org_id, "value_cents": 500_000, "stage": "won"}
    ).json()
    response = client.patch(f"/api/deals/{deal['id']}", json={"close_date": None})
    assert response.status_code == 422
    assert error_of(response)["fields"] == {"close_date": "Enter the date it closed"}
    assert client.get(f"/api/deals/{deal['id']}").json()["close_date"] == deal["close_date"]
