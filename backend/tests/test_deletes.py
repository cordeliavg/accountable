"""R33-R35, Concerns 1 and 2, Risk 16: deleting records and their links."""

import pytest
from conftest import make_activity, make_contact, make_deal, make_org
from sqlalchemy import func, select
from sqlalchemy.engine import Connection

from accountable.db import activities, contacts, deals, organizations
from accountable.errors import ValidationFailed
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
