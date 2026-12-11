"""R33-R35, R97, Concerns 1 and 2, Risk 16: deleting records and their links, and the deals quotes hold."""

import pytest
from conftest import error_of, make_activity, make_contact, make_deal, make_org
from sqlalchemy import delete, func, select
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError

from accountable import areas, db
from accountable.db import activities, contacts, deals, organizations
from accountable.errors import ValidationFailed
from accountable.quotes.tables import quotes
from accountable.rules import deletes, stages


def count(conn, table, *where):
    return conn.execute(select(func.count()).select_from(table).where(*where)).scalar_one()


def exists(conn, table, record_id):
    return count(conn, table, table.c.id == record_id) == 1


def row(conn, table, record_id):
    return conn.execute(select(table).where(table.c.id == record_id)).mappings().one()


@pytest.fixture
def world(conn):
    """Acme with two contacts and two deals, plus a deal at another org led by an Acme contact."""
    acme = make_org(conn, "Acme")
    other = make_org(conn, "Bluefin Freight")
    ana = make_contact(conn, "Ana Lopez", organization_id=acme)
    ben = make_contact(conn, "Ben Ortiz", organization_id=acme)
    d1 = make_deal(conn, name="Acme rollout", organization_id=acme, stage="proposal", main_contact_id=ana)
    d2 = make_deal(conn, name="Acme support", organization_id=acme, stage="new", main_contact_id=ben)
    elsewhere = make_deal(conn, name="Bluefin pilot", organization_id=other, stage="new", main_contact_id=ana)
    stages.move_deal(conn, d1, "negotiation", by=None)  # a stage-change entry on d1
    a_contact_only = make_activity(conn, "Ana, contact only", contact_id=ana)
    a_on_d1 = make_activity(conn, "On Acme rollout, shown on Ana", deal_id=d1)
    a_d1_only = make_activity(conn, "On Acme rollout only", deal_id=d1, also_on_contact=False)
    a_on_elsewhere = make_activity(conn, "On Bluefin pilot, shown on Ana", deal_id=elsewhere)
    return {
        "acme": acme,
        "other": other,
        "ana": ana,
        "ben": ben,
        "d1": d1,
        "d2": d2,
        "elsewhere": elsewhere,
        "a_contact_only": a_contact_only,
        "a_on_d1": a_on_d1,
        "a_d1_only": a_d1_only,
        "a_on_elsewhere": a_on_elsewhere,
    }


# links


def test_links_of_an_organization(conn, world):
    info = deletes.links(conn, "organization", world["acme"])
    assert info["name"] == "Acme"
    assert [c["name"] for c in info["groups"]["contacts"]] == ["Ana Lopez", "Ben Ortiz"]
    assert [d["name"] for d in info["groups"]["deals"]] == ["Acme rollout", "Acme support"]
    assert info["groups"]["activities"] == []
    assert info["has_links"] is True
    everything = info["effects"]["all"]
    assert everything["deals_losing_contact"] == [{"id": world["elsewhere"], "name": "Bluefin pilot"}]
    # Ana's own note and both notes on Acme rollout lose every link; the Bluefin one stays on its deal.
    assert everything["activities_without_link"] == 3
    assert everything["linked_records"] == 2 + 2 + 3
    assert info["effects"]["only"]["linked_records"] == 0


def test_links_of_a_contact(conn, world):
    info = deletes.links(conn, "contact", world["ana"])
    assert [d["name"] for d in info["groups"]["deals"]] == ["Acme rollout", "Bluefin pilot"]
    assert {a["id"] for a in info["groups"]["activities"]} == {
        world["a_contact_only"],
        world["a_on_d1"],
        world["a_on_elsewhere"],
    }
    assert info["groups"]["activities"][0]["name"].startswith("Note: ")
    # "Delete only": Ana's own note has no other link and goes.
    assert info["effects"]["only"]["activities_without_link"] == 1


def test_links_of_a_deal(conn, world):
    info = deletes.links(conn, "deal", world["d1"])
    assert {a["id"] for a in info["groups"]["activities"]} == {world["a_on_d1"], world["a_d1_only"]}
    assert info["effects"]["only"]["activities_without_link"] == 1  # the one not on Ana


def test_a_record_with_no_links(conn):
    lonely = make_org(conn, "Lonely")
    info = deletes.links(conn, "organization", lonely)
    assert info["has_links"] is False
    deletes.delete_record(conn, "organization", lonely, "all", by=None)
    assert not exists(conn, organizations, lonely)


# Organization


def test_delete_everything_on_an_organization(conn, world):
    result = deletes.delete_record(conn, "organization", world["acme"], "all", by=None)
    for table, key in [(organizations, "acme"), (contacts, "ana"), (contacts, "ben"), (deals, "d1"), (deals, "d2")]:
        assert not exists(conn, table, world[key]), key
    for key in ["a_contact_only", "a_on_d1", "a_d1_only"]:
        assert not exists(conn, activities, world[key]), key
    assert count(conn, activities, activities.c.kind == "stage_change", activities.c.deal_id == world["d1"]) == 0
    # The deal at another organization is kept, with no main contact (Risk 16).
    kept = row(conn, deals, world["elsewhere"])
    assert kept["main_contact_id"] is None
    # Its activity stays on the deal, without Ana (Concern 2).
    stays = row(conn, activities, world["a_on_elsewhere"])
    assert (stays["contact_id"], stays["deal_id"]) == (None, world["elsewhere"])
    assert result["name"] == "Acme"
    assert result["linked_records"] == 7


def test_delete_only_the_organization(conn, world):
    result = deletes.delete_record(conn, "organization", world["acme"], "only", by=None)
    assert not exists(conn, organizations, world["acme"])
    assert row(conn, contacts, world["ana"])["organization_id"] is None
    assert row(conn, deals, world["d1"])["organization_id"] is None
    assert row(conn, deals, world["d2"])["organization_id"] is None
    assert count(conn, activities) == 5  # nothing else changed
    assert result["linked_records"] == 0


def test_delete_some_of_an_organization(conn, world):
    deletes.delete_record(
        conn, "organization", world["acme"], "some", {"contacts": [world["ben"]], "deals": [world["d1"]]}, by=None
    )
    assert not exists(conn, contacts, world["ben"])
    assert not exists(conn, deals, world["d1"])
    assert row(conn, contacts, world["ana"])["organization_id"] is None  # kept, unlinked
    kept = row(conn, deals, world["d2"])
    assert kept["organization_id"] is None and kept["main_contact_id"] is None  # Ben was its main contact
    # The note on d1 that also showed on Ana stays with Ana; the d1-only note goes.
    stays = row(conn, activities, world["a_on_d1"])
    assert (stays["contact_id"], stays["deal_id"]) == (world["ana"], None)
    assert not exists(conn, activities, world["a_d1_only"])


# Contact


def test_delete_everything_on_a_contact(conn, world):
    deletes.delete_record(conn, "contact", world["ana"], "all", by=None)
    assert not exists(conn, contacts, world["ana"])
    assert not exists(conn, deals, world["d1"])
    assert not exists(conn, deals, world["elsewhere"])
    for key in ["a_contact_only", "a_on_d1", "a_d1_only", "a_on_elsewhere"]:
        assert not exists(conn, activities, world[key]), key
    assert exists(conn, deals, world["d2"])


def test_delete_only_the_contact(conn, world):
    stages.move_deal(conn, world["d1"], "won", by=None)  # makes Ana a customer, with a status-change entry
    deletes.delete_record(conn, "contact", world["ana"], "only", by=None)
    assert not exists(conn, contacts, world["ana"])
    assert row(conn, deals, world["d1"])["main_contact_id"] is None
    assert row(conn, deals, world["elsewhere"])["main_contact_id"] is None
    assert not exists(conn, activities, world["a_contact_only"])  # no link left
    assert row(conn, activities, world["a_on_d1"])["contact_id"] is None  # stays on the deal
    assert row(conn, activities, world["a_on_elsewhere"])["deal_id"] == world["elsewhere"]
    assert count(conn, activities, activities.c.kind == "status_change") == 0
    assert count(conn, activities, activities.c.kind == "stage_change") == 2  # they stay with the deal


def test_delete_some_of_a_contact(conn, world):
    deletes.delete_record(
        conn,
        "contact",
        world["ana"],
        "some",
        {"deals": [world["elsewhere"]], "activities": [world["a_on_d1"]]},
        by=None,
    )
    assert not exists(conn, deals, world["elsewhere"])
    assert not exists(conn, activities, world["a_on_d1"])
    assert not exists(conn, activities, world["a_on_elsewhere"])  # its deal went and so did Ana
    assert row(conn, deals, world["d1"])["main_contact_id"] is None
    assert exists(conn, activities, world["a_d1_only"])


# Deal


def test_delete_everything_on_a_deal(conn, world):
    deletes.delete_record(conn, "deal", world["d1"], "all", by=None)
    assert not exists(conn, deals, world["d1"])
    assert not exists(conn, activities, world["a_on_d1"])
    assert not exists(conn, activities, world["a_d1_only"])
    assert count(conn, activities, activities.c.kind == "stage_change") == 0
    assert exists(conn, contacts, world["ana"])


def test_delete_only_the_deal(conn, world):
    result = deletes.delete_record(conn, "deal", world["d1"], "only", by=None)
    stays = row(conn, activities, world["a_on_d1"])
    assert (stays["contact_id"], stays["deal_id"]) == (world["ana"], None)
    assert not exists(conn, activities, world["a_d1_only"])
    assert result["activities_without_link"] == 1


def test_delete_some_of_a_deal(conn, world):
    deletes.delete_record(conn, "deal", world["d1"], "some", {"activities": [world["a_on_d1"]]}, by=None)
    assert not exists(conn, activities, world["a_on_d1"])
    assert not exists(conn, activities, world["a_d1_only"])  # no link left


# Guards


def test_some_refuses_records_that_are_not_linked(conn, world):
    with pytest.raises(ValidationFailed):
        deletes.delete_record(conn, "organization", world["acme"], "some", {"deals": [world["elsewhere"]]}, by=None)


def test_preview_matches_what_the_delete_does(conn, world):
    choice = {"contacts": [world["ben"]], "deals": [world["d1"]]}
    preview = deletes.preview(conn, "organization", world["acme"], "some", choice)
    result = deletes.delete_record(conn, "organization", world["acme"], "some", choice, by=None)
    assert {k: result[k] for k in preview} == preview


def test_a_failure_part_way_through_rolls_back_the_whole_delete(engine, monkeypatch):
    with engine.begin() as conn:
        acme = make_org(conn, "Acme")
        ana = make_contact(conn, "Ana Lopez", organization_id=acme)
        make_deal(conn, name="Acme rollout", organization_id=acme, main_contact_id=ana)

    real_execute = Connection.execute

    def failing_execute(self, statement, *args, **kwargs):
        if getattr(statement, "table", None) is organizations and statement.is_delete:
            raise RuntimeError("disk full")
        return real_execute(self, statement, *args, **kwargs)

    monkeypatch.setattr(Connection, "execute", failing_execute)
    with pytest.raises(RuntimeError), engine.begin() as conn:
        deletes.delete_record(conn, "organization", acme, "all", by=None)
    monkeypatch.undo()

    with engine.connect() as conn:
        assert count(conn, organizations) == 1
        assert count(conn, contacts) == 1
        assert count(conn, deals) == 1


# R97: a quote holds its deal, whichever record the delete starts from.


def add_quote(api, deal: int) -> int:
    reply = api.post("/api/quotes", json={"deal_id": deal})
    assert reply.status_code == 201, reply.text
    return reply.json()["id"]


def delete_through_api(api, path: str, mode: str, delete_ids=None):
    return api.post(f"{path}/delete", json={"mode": mode, "delete_ids": delete_ids or {}})


def quote_count() -> int:
    with db.reading() as conn:
        return count(conn, quotes)


def test_quotes_invoices_and_bills_hold_what_they_point_at_on_the_app(api):
    assert api.app.state.holds == list(areas.HOLDS)
    assert [(hold.held, hold.noun) for hold in api.app.state.holds] == [
        (deals, "quote"),
        (deals, "invoice"),
        (organizations, "invoice"),
        (organizations, "bill"),
    ]


def test_a_deal_with_quotes_cant_be_deleted_whatever_the_choice(api, make):
    deal = make.deal("Annual support", stage="proposal")
    add_quote(api, deal)
    add_quote(api, deal)
    words = "This deal has 2 quotes, so it can't be deleted."

    links = api.get(f"/api/deals/{deal}/links").json()
    assert links["held_by"] == [{"noun": "quote", "count": 2}]
    assert (links["effects"]["all"]["refused"], links["effects"]["only"]["refused"]) == (words, words)
    for mode in ("all", "only", "some"):
        refused = delete_through_api(api, f"/api/deals/{deal}", mode)
        assert (refused.status_code, error_of(refused)["message"]) == (409, words), mode
    assert api.get(f"/api/deals/{deal}").status_code == 200
    assert quote_count() == 2


def test_an_organization_cant_delete_its_deals_with_quotes_but_can_delete_only_itself(api, make, deal_row):
    organization = make.organization("Harbor & Pine")
    held = make.deal("Renewal", stage="proposal", organization_id=organization)
    free = make.deal("Kiosks", stage="new", organization_id=organization)
    quote = add_quote(api, held)
    path = f"/api/organizations/{organization}"
    words = "Renewal has 1 quote, so it can't be deleted."

    links = api.get(f"{path}/links").json()
    assert links["held_by"] == []
    assert {deal["name"]: deal["held_by"] for deal in links["groups"]["deals"]} == {
        "Kiosks": [],
        "Renewal": [{"noun": "quote", "count": 1}],
    }
    assert (links["effects"]["all"]["refused"], links["effects"]["only"]["refused"]) == (words, None)
    for mode, ticked in (("all", None), ("some", {"deals": [held, free]}), ("some", {"deals": [held]})):
        refused = delete_through_api(api, path, mode, ticked)
        assert (refused.status_code, error_of(refused)["message"]) == (409, words), (mode, ticked)
    assert api.get(path).status_code == 200

    assert delete_through_api(api, path, "some", {"deals": [free]}).status_code == 200
    assert api.get(f"/api/deals/{free}").status_code == 404
    assert deal_row(held).organization_id is None
    assert api.get(f"/api/quotes/{quote}").json()["prepared_for"]["organization"] is None


def test_only_this_organization_leaves_its_deals_and_their_quotes(api, make, deal_row):
    organization = make.organization("Harbor & Pine")
    held = make.deal("Renewal", stage="proposal", organization_id=organization)
    add_quote(api, held)
    assert delete_through_api(api, f"/api/organizations/{organization}", "only").status_code == 200
    assert deal_row(held).organization_id is None
    assert quote_count() == 1


def test_two_held_deals_are_named_together(api, make):
    organization = make.organization("Harbor & Pine")
    for name in ("Renewal", "Kiosks", "Upgrade"):
        add_quote(api, make.deal(name, stage="proposal", organization_id=organization))
    links = api.get(f"/api/organizations/{organization}/links").json()
    assert links["effects"]["all"]["refused"] == "Kiosks and 2 other deals have quotes, so they can't be deleted."


def test_a_contact_cant_delete_the_deals_they_lead_with_quotes_but_can_delete_only_themselves(api, make, deal_row):
    organization = make.organization("Harbor & Pine")
    contact = make.contact("Sam Carter", organization_id=organization)
    held = make.deal("Renewal", stage="proposal", organization_id=organization, main_contact_id=contact)
    add_quote(api, held)
    path = f"/api/contacts/{contact}"

    refused = delete_through_api(api, path, "all")
    assert (refused.status_code, error_of(refused)["message"]) == (409, "Renewal has 1 quote, so it can't be deleted.")
    assert delete_through_api(api, path, "only").status_code == 200
    assert deal_row(held).main_contact_id is None
    assert quote_count() == 1


def test_a_quote_added_after_the_dialog_opened_is_caught_by_the_delete(api, make):
    deal = make.deal("Renewal", stage="proposal")
    assert api.get(f"/api/deals/{deal}/links").json()["effects"]["all"]["refused"] is None
    add_quote(api, deal)  # a teammate's, while the dialog is open
    refused = delete_through_api(api, f"/api/deals/{deal}", "all")
    assert (refused.status_code, error_of(refused)["message"]) == (
        409,
        "This deal has 1 quote, so it can't be deleted.",
    )
    assert quote_count() == 1


def test_the_preview_of_a_choice_says_why_its_refused(api, make):
    organization = make.organization("Harbor & Pine")
    held = make.deal("Renewal", stage="proposal", organization_id=organization)
    add_quote(api, held)
    preview = api.post(
        f"/api/organizations/{organization}/delete",
        json={"mode": "some", "delete_ids": {"deals": [held]}, "dry_run": True},
    )
    assert preview.json()["refused"] == "Renewal has 1 quote, so it can't be deleted."


def test_the_database_refuses_a_held_delete_that_gets_past_the_rules(api, make):
    deal = make.deal("Renewal", stage="proposal")
    add_quote(api, deal)
    with pytest.raises(IntegrityError), db.writing() as conn:
        conn.execute(delete(deals).where(deals.c.id == deal))


# R113: an invoice holds its deal, drafts included, and an issued one the organization it was
# billed to, which no choice can then delete.


def test_a_deal_with_a_draft_invoice_cant_be_deleted(api, make):
    deal = make.deal("Annual support", stage="won")
    make.invoice(deal)
    words = "This deal has 1 invoice, so it can't be deleted."
    links = api.get(f"/api/deals/{deal}/links").json()
    assert links["held_by"] == [{"noun": "invoice", "count": 1}]
    refused = delete_through_api(api, f"/api/deals/{deal}", "all")
    assert (refused.status_code, error_of(refused)["message"]) == (409, words)


def test_an_organization_an_issued_invoice_was_billed_to_cant_be_deleted_by_any_choice(api, make):
    organization = make.organization("Harbor & Pine")
    deal = make.deal("Renewal", stage="won", organization_id=organization)
    make.invoice(deal, status="issued", number="INV-0001", organization_id=organization)
    make.invoice(deal, status="issued", number="INV-0002", organization_id=organization)
    path = f"/api/organizations/{organization}"
    words = "Harbor & Pine has 2 invoices, so it can't be deleted."

    links = api.get(f"{path}/links").json()
    assert links["held_by"] == [{"noun": "invoice", "count": 2}]
    assert (links["effects"]["all"]["refused"], links["effects"]["only"]["refused"]) == (words, words)
    for mode in ("all", "only", "some"):
        refused = delete_through_api(api, path, mode)
        assert (refused.status_code, error_of(refused)["message"]) == (409, words), mode
    assert api.get(path).status_code == 200


def test_only_this_organization_still_works_when_its_deal_holds_a_draft_invoice(api, make, deal_row):
    """A draft isn't billed to anyone yet, so it holds the deal and not the organization."""
    organization = make.organization("Harbor & Pine")
    deal = make.deal("Renewal", stage="won", organization_id=organization)
    make.invoice(deal)
    assert delete_through_api(api, f"/api/organizations/{organization}", "only").status_code == 200
    assert deal_row(deal).organization_id is None
