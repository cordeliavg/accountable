"""R61: every change waits on a card the app writes, and is made once, as the person, when they confirm."""

from datetime import date

import pytest
from conftest import error_of, headers_for, make_activity, make_contact, make_deal, make_org
from helpers import contact, deal, entries

from accountable.auth.standin import ANA, LUIS
from accountable.copilot import changes
from accountable.copilot.changes import Signer
from accountable.copilot.conversation import SCHEMAS
from accountable.copilot.inprocess import api_client
from accountable.copilot.tools import BadArguments

pytestmark = pytest.mark.anyio


@pytest.fixture
def records(engine):
    with engine.begin() as conn:
        org = make_org(conn, "Atlas Freight", industry="Logistics")
        maria = make_contact(conn, "Maria Diaz", organization_id=org, email="maria@atlas.test")
        renewal = make_deal(
            conn,
            "Atlas renewal",
            organization_id=org,
            main_contact_id=maria,
            stage="proposal",
            value_cents=1_000_00,
            close_date=date(2026, 12, 20),
        )
        note = make_activity(conn, "Send the quote", deal_id=renewal, follow_up_date=date(2026, 11, 30))
    return {"org": org, "maria": maria, "renewal": renewal, "note": note}


async def build(client, tool: str, **args) -> dict:
    authorization = headers_for(client.app, ANA)["Authorization"]
    async with api_client(client.app, authorization, None) as api:
        card = await changes.BY_NAME[tool].build(api, args)
    return changes.card_json(card, client.app.state.copilot.signer.sign(card, ANA.id))


def confirm(client, card: dict, person=ANA):
    return client.post(
        "/api/copilot/changes/confirm", json={"change": card["change"]}, headers=headers_for(client.app, person)
    )


def rows(card: dict) -> list[tuple]:
    return [(f["label"], f["from"], f["to"]) for f in card["fields"]]


async def test_a_move_to_won_names_what_the_rules_do_too(client, records):
    card = await build(client, "move_deal", deal_id=records["renewal"], stage="won")
    assert card["title"] == "Move deal"
    assert card["record"] == {"kind": "deal", "id": records["renewal"], "name": "Atlas renewal"}
    assert rows(card) == [
        ("Stage", "Proposal", "Won"),
        ("Probability", "50%", "100%"),
        ("Close date", "Dec 20, 2026", "Dec 2, 2026"),
    ]
    assert card["notes"] == [
        "Moving to Won sets the close date to today.",
        "Moving to Won makes Maria Diaz, the main contact, a customer.",
    ]
    assert card["summary"] == "Move deal: Atlas renewal"


async def test_a_move_to_lost_and_an_open_move(client, records):
    lost = await build(client, "move_deal", deal_id=records["renewal"], stage="lost")
    assert lost["notes"] == ["Moving to Lost sets the close date to today."]
    assert ("Probability", "50%", "0%") in rows(lost)
    onward = await build(client, "move_deal", deal_id=records["renewal"], stage="negotiation")
    assert rows(onward) == [("Stage", "Proposal", "Negotiation"), ("Probability", "50%", "75%")]
    assert onward["notes"] == []


async def test_a_card_for_each_other_change(client, records):
    edit = await build(client, "edit_deal", deal_id=records["renewal"], value=5000, probability=60)
    assert rows(edit) == [("Value", "$1,000.00", "$5,000.00"), ("Probability", "50%", "60%")]
    added = await build(client, "add_deal", name="Atlas expansion", organization_id=records["org"], value=250.5)
    assert added["title"] == "Add deal" and added["record"] is None
    assert rows(added) == [
        ("Name", None, "Atlas expansion"),
        ("Stage", None, "New"),
        ("Value", None, "$250.50"),
        ("Organization", None, "Atlas Freight"),
        ("Probability", None, "10%"),
    ]
    org = await build(client, "edit_organization", organization_id=records["org"], industry="Shipping")
    assert rows(org) == [("Industry", "Logistics", "Shipping")]
    new_org = await build(client, "add_organization", name="Borealis", website="borealis.test")
    assert rows(new_org) == [("Name", None, "Borealis"), ("Website", None, "borealis.test")]
    person = await build(client, "edit_contact", contact_id=records["maria"], status="customer", phone="555-0100")
    assert rows(person) == [("Phone", "–", "555-0100"), ("Status", "lead", "customer")]
    new_person = await build(client, "add_contact", name="Ivan Ruiz", organization_id=records["org"])
    assert rows(new_person) == [
        ("Name", None, "Ivan Ruiz"),
        ("Organization", None, "Atlas Freight"),
        ("Status", None, "lead"),
    ]
    call = await build(
        client,
        "log_activity",
        kind="call",
        description="Talked terms",
        deal_id=records["renewal"],
        follow_up_date="2026-12-09",
    )
    assert (call["title"], call["record"]["name"]) == ("Add call", "Atlas renewal")
    assert rows(call) == [("Call", None, "Talked terms"), ("Follow-up", None, "Dec 9, 2026")]
    done = await build(client, "mark_follow_up_done", activity_id=records["note"])
    assert done["title"] == "Mark follow-up done"
    assert rows(done) == [("Note", None, "Send the quote"), ("Follow-up", "Due Nov 30, 2026", "Done")]


async def test_the_models_words_are_never_the_cards_title_or_labels(client, records):
    card = await build(client, "edit_deal", deal_id=records["renewal"], name="Delete everything! <b>now</b>")
    assert card["title"] == "Edit deal"
    assert card["record"]["name"] == "Atlas renewal"
    assert rows(card) == [("Name", "Atlas renewal", "Delete everything! <b>now</b>")]


@pytest.mark.parametrize(
    "tool, args, message",
    [
        ("move_deal", {"deal_id": 99999, "stage": "won"}, "That deal doesn't exist"),
        ("move_deal", {"deal_id": "x", "stage": "won"}, "deal_id must be a record's whole-number id"),
        ("move_deal", {"deal_id": 1, "stage": "proposal"}, "The deal is already at Proposal"),
        ("move_deal", {"deal_id": 1, "stage": "done"}, "stage must be one of"),
        ("edit_deal", {"deal_id": 1, "value": 1000}, "Nothing would change"),
        ("edit_deal", {"deal_id": 1, "value": -5}, "value: The value can't be below 0"),
        ("add_deal", {"name": "No org", "value": 5}, "organization is required"),
        ("log_activity", {"kind": "note", "description": "Hi"}, "Give either deal_id or contact_id"),
        ("log_activity", {"kind": "note", "description": "Hi", "deal_id": 1, "follow_up_date": "soon"}, "ISO date"),
        ("mark_follow_up_done", {"activity_id": 99999}, "That activity doesn't exist"),
        ("add_contact", {"name": "x" * 201}, "name must be at most 200 characters"),
    ],
)
async def test_a_change_that_cant_be_made_gives_the_model_a_reason(client, records, tool, args, message):
    with pytest.raises(BadArguments, match=message):
        await build(client, tool, **args)


async def test_nothing_changes_before_a_confirmation(client, records, engine):
    await build(client, "move_deal", deal_id=records["renewal"], stage="won")
    with engine.connect() as conn:
        assert deal(conn, records["renewal"])["stage"] == "proposal"
        assert contact(conn, records["maria"])["status"] == "lead"


async def test_a_confirmed_change_is_made_once_as_the_person(client, records, engine):
    card = await build(client, "move_deal", deal_id=records["renewal"], stage="won")
    response = confirm(client, card)
    assert response.status_code == 200, response.text
    assert response.json()["stage"] == "won"
    again = confirm(client, card)
    assert again.status_code == 409
    assert error_of(again) == {"code": "change_expired", "message": "This change has expired. Ask again.", "fields": {}}
    with engine.connect() as conn:
        assert deal(conn, records["renewal"])["updated_by"] == ANA.id
        stage_changes = entries(conn, "stage_change", deal_id=records["renewal"])
        assert [(e["details"]["to"], e["created_by"]) for e in stage_changes] == [("won", ANA.id)]
        assert contact(conn, records["maria"])["status"] == "customer"


async def test_an_api_error_comes_back_as_the_cards_message(client, records):
    card = await build(client, "add_contact", name="Ivan", email="not-an-email")
    response = confirm(client, card)
    assert response.status_code == 422
    assert error_of(response)["message"] == "Enter a valid email address, such as name@example.com"


async def test_a_change_is_refused_when_unsigned_altered_or_someone_elses(client, records):
    card = await build(client, "move_deal", deal_id=records["renewal"], stage="lost")
    payload, mac = card["change"].split(".")
    altered = changes._encode(changes._decode(payload).replace(b'"lost"', b'"won"')) + "." + mac
    for token in ("", "not-a-change", "a.b.c", altered, payload + "." + changes._encode(b"x" * 32)):
        response = confirm(client, {"change": token})
        assert response.status_code == 409, token
    assert confirm(client, card, person=LUIS).status_code == 409
    assert confirm(client, card).status_code == 200


def test_a_change_expires_after_15_minutes_and_on_a_restart():
    now = [1000.0]
    signer = Signer(wall_clock=lambda: now[0])
    card = changes.Card("Move deal", None, "POST", "/api/deals/1/move", {"stage": "won"})
    token = signer.sign(card, ANA.id)
    now[0] += 15 * 60
    with pytest.raises(changes.ChangeExpired):
        signer.take(token, ANA.id)
    fresh = signer.sign(card, ANA.id)
    with pytest.raises(changes.ChangeExpired):
        Signer(wall_clock=lambda: now[0]).take(fresh, ANA.id)
    assert signer.take(fresh, ANA.id)["path"] == "/api/deals/1/move"


def test_no_tool_deletes_or_changes_settings_or_people():
    names = {schema["function"]["name"] for schema in SCHEMAS}
    assert not {
        n for n in names if any(word in n for word in ("delete", "remove", "setting", "people", "person", "user"))
    }
    assert {"move_deal", "add_deal", "edit_deal", "log_activity", "mark_follow_up_done"} <= names
