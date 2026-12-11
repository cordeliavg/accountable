"""R5, R7, R28, R36 and Risks 2 and 4: every endpoint."""

from datetime import timedelta

import pytest
from conftest import LOCAL, TODAY, error_of, settings_for
from fastapi.testclient import TestClient

from accountable.main import create_app


def make_org(client, name="Acme", **fields):
    response = client.post("/api/organizations", json={"name": name, **fields})
    assert response.status_code == 201, response.text
    return response.json()


def make_contact(client, name="Ana Lopez", **fields):
    response = client.post("/api/contacts", json={"name": name, **fields})
    assert response.status_code == 201, response.text
    return response.json()


def make_deal(client, name="Deal", organization_id=None, stage="new", value_cents=100_000, **fields):
    if organization_id is None:
        organization_id = make_org(client, f"Org for {name}")["id"]
    body = {"name": name, "organization_id": organization_id, "stage": stage, "value_cents": value_cents, **fields}
    response = client.post("/api/deals", json=body)
    assert response.status_code == 201, response.text
    return response.json()


# Health, errors, stages


def test_health(client):
    assert client.get("/api/health").json() == {"ok": True}


def test_unknown_records_and_paths_use_the_error_shape(client):
    for path in ("/api/organizations/999", "/api/contacts/999", "/api/deals/999", "/api/nothing-here"):
        response = client.get(path)
        assert response.status_code == 404, path
        assert error_of(response)["code"] == "not_found"


def test_stages(client):
    assert client.get("/api/stages").json() == [
        {"key": "new", "name": "New", "probability": 10, "closed": False},
        {"key": "qualified", "name": "Qualified", "probability": 25, "closed": False},
        {"key": "proposal", "name": "Proposal", "probability": 50, "closed": False},
        {"key": "negotiation", "name": "Negotiation", "probability": 75, "closed": False},
        {"key": "won", "name": "Won", "probability": 100, "closed": True},
        {"key": "lost", "name": "Lost", "probability": 0, "closed": True},
    ]


# Organizations


def test_organization_create_read_update(client):
    org = make_org(client, "Acme", website="acme.example", industry="Retail", notes="Big")
    assert org["name"] == "Acme" and org["contacts"] == [] and org["deals"] == []
    response = client.patch(f"/api/organizations/{org['id']}", json={"industry": "Software"})
    assert response.status_code == 200
    again = client.get(f"/api/organizations/{org['id']}").json()
    assert again["industry"] == "Software" and again["website"] == "acme.example"


def test_organization_page_shows_its_contacts_and_deals(client):
    org = make_org(client, "Acme")
    ana = make_contact(client, "Ana", organization_id=org["id"])
    make_deal(
        client,
        "Rollout",
        organization_id=org["id"],
        main_contact_id=ana["id"],
        close_date="2026-11-01",
        stage="proposal",
    )
    detail = client.get(f"/api/organizations/{org['id']}").json()
    assert [c["name"] for c in detail["contacts"]] == ["Ana"]
    [deal] = detail["deals"]
    assert deal["name"] == "Rollout" and deal["main_contact"]["name"] == "Ana" and deal["late"] is True


def test_organization_list_counts(client):
    org = make_org(client, "Acme")
    make_contact(client, "Ana", organization_id=org["id"])
    make_deal(client, "Open one", organization_id=org["id"], value_cents=500)
    make_deal(client, "Won one", organization_id=org["id"], value_cents=900, stage="won")
    [item] = client.get("/api/organizations", params={"q": "acme"}).json()["items"]
    assert (item["contacts_count"], item["deals_count"], item["open_value_cents"]) == (1, 2, 500)


def test_paging(client):
    for i in range(30):
        make_org(client, f"Org {i:02d}")
    first = client.get("/api/organizations").json()
    assert first["total"] == 30 and first["page"] == 1 and first["page_size"] == 25
    assert len(first["items"]) == 25
    second = client.get("/api/organizations", params={"page": 2}).json()
    assert [o["name"] for o in second["items"]] == [f"Org {i}" for i in range(25, 30)]
    assert client.get("/api/organizations", params={"page": 3}).json()["items"] == []
    assert client.get("/api/organizations", params={"page": 0}).status_code == 422


def test_unknown_sort_is_refused(client):
    err = error_of(client.get("/api/organizations", params={"sort": "secret"}))
    assert "sort" in err["fields"]


@pytest.mark.parametrize(
    "path, sort",
    [
        ("/api/organizations", s)
        for s in ("name", "industry", "website", "contacts", "deals", "open_value", "created_at")
    ]
    + [("/api/contacts", s) for s in ("name", "email", "phone", "job_title", "organization", "status", "created_at")]
    + [
        ("/api/deals", s)
        for s in ("name", "organization", "main_contact", "stage", "value", "probability", "close_date", "created_at")
    ],
)
def test_every_column_sorts_both_ways(seeded_client, path, sort):
    asc = [r["id"] for r in seeded_client.get(path, params={"sort": sort, "page_size": 100}).json()["items"]]
    desc = [
        r["id"]
        for r in seeded_client.get(path, params={"sort": sort, "order": "desc", "page_size": 100}).json()["items"]
    ]
    assert len(asc) > 5
    assert asc == list(reversed(desc))


# Contacts


def test_contact_create_read_update(client):
    org = make_org(client, "Acme")
    ana = make_contact(client, "Ana", email="ana@acme.example", organization_id=org["id"], job_title="CTO")
    assert ana["status"] == "lead" and ana["organization"] == {"id": org["id"], "name": "Acme"}
    response = client.patch(f"/api/contacts/{ana['id']}", json={"status": "qualified", "phone": "555"})
    assert response.json()["status"] == "qualified"
    [entry] = response.json()["timeline"]
    assert entry["kind"] == "status_change" and entry["details"] == {"from": "lead", "to": "qualified"}


def test_contact_status_filter(seeded_client):
    for status in ("lead", "qualified", "customer"):
        items = seeded_client.get("/api/contacts", params={"status": status, "page_size": 100}).json()["items"]
        assert items and {c["status"] for c in items} == {status}
    total = seeded_client.get("/api/contacts").json()["total"]
    by_status = sum(
        seeded_client.get("/api/contacts", params={"status": s}).json()["total"]
        for s in ("lead", "qualified", "customer")
    )
    assert total == by_status


def test_contact_page_shows_organization_deals_and_timeline(client):
    org = make_org(client, "Acme")
    ana = make_contact(client, "Ana", organization_id=org["id"])
    deal = make_deal(client, "Rollout", organization_id=org["id"], main_contact_id=ana["id"])
    client.post("/api/activities", json={"kind": "call", "description": "On the deal", "deal_id": deal["id"]})
    client.post("/api/activities", json={"kind": "note", "description": "Just Ana", "contact_id": ana["id"]})
    detail = client.get(f"/api/contacts/{ana['id']}").json()
    assert detail["organization"]["name"] == "Acme"
    assert [d["name"] for d in detail["deals"]] == ["Rollout"]
    assert {e["description"] for e in detail["timeline"]} == {"On the deal", "Just Ana"}
    hidden = client.get(f"/api/contacts/{ana['id']}", params={"deal_activity": "false"}).json()
    assert [e["description"] for e in hidden["timeline"]] == ["Just Ana"]
    assert hidden["deal_activity"] is False


# Deals


def test_deal_create_read_update(client):
    deal = make_deal(client, "Rollout", value_cents=123456, close_date="2027-01-15")
    assert deal["probability"] == 10 and deal["stage"] == "new" and deal["timeline"] == []
    assert deal["close_date"] == "2027-01-15" and deal["late"] is False
    updated = client.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal", "probability": 60}).json()
    assert updated["probability"] == 60
    assert updated["timeline"][0]["details"] == {"from": "new", "to": "proposal"}


def test_a_deal_is_worth_up_to_a_trillion_dollars_as_a_quote_can_be(client):
    """R81, R94: an accepted quote can make its deal worth up to $1 trillion, so the deal's own form
    takes that much too, and a save of its other fields still works."""
    deal = make_deal(client, "Enterprise", value_cents=100_000_000_000_000)
    assert deal["value_cents"] == 100_000_000_000_000
    renamed = client.patch(
        f"/api/deals/{deal['id']}", json={"name": "Enterprise renewal", "value_cents": deal["value_cents"]}
    )
    assert renamed.status_code == 200, renamed.text
    org = make_org(client, "Bigger")["id"]
    refused = client.post(
        "/api/deals",
        json={"name": "Too much", "organization_id": org, "stage": "new", "value_cents": 100_000_000_000_001},
    )
    assert refused.status_code == 422
    assert set(error_of(refused)["fields"]) == {"value_cents"}


def test_deal_stage_filter(seeded_client):
    for stage in ("new", "won", "lost"):
        items = seeded_client.get("/api/deals", params={"stage": stage, "page_size": 100}).json()["items"]
        assert items and {d["stage"] for d in items} == {stage}
    assert seeded_client.get("/api/deals", params={"stage": "archived"}).status_code == 422


def test_deal_list_marks_late_deals(seeded_client):
    items = seeded_client.get("/api/deals", params={"page_size": 100}).json()["items"]
    late = [d for d in items if d["late"]]
    assert len(late) in (3, 4)
    assert all(d["stage"] not in ("won", "lost") and d["close_date"] < TODAY.isoformat() for d in late)


def test_move(client):
    org = make_org(client)
    person = make_contact(client, "Ana")
    a = make_deal(client, "A", organization_id=org["id"], stage="negotiation")
    moving = make_deal(client, "Moving", organization_id=org["id"], stage="proposal", main_contact_id=person["id"])
    response = client.post(f"/api/deals/{moving['id']}/move", json={"stage": "negotiation", "before_id": a["id"]})
    assert response.status_code == 200
    assert response.json()["stage"] == "negotiation" and response.json()["probability"] == 75
    won = client.post(f"/api/deals/{moving['id']}/move", json={"stage": "won"}).json()
    assert won["close_date"] == TODAY.isoformat()
    assert client.get(f"/api/contacts/{person['id']}").json()["status"] == "customer"
    err = error_of(client.post(f"/api/deals/{moving['id']}/move", json={"stage": "won", "before_id": 99999}))
    assert "before_id" in err["fields"]


# Pipeline


def test_pipeline_has_every_open_deal_and_recent_closed_ones(seeded_client, client):
    org = make_org(client, "Old closed")
    make_deal(
        client,
        "Won long ago",
        organization_id=org["id"],
        stage="won",
        close_date=(TODAY - timedelta(days=91)).isoformat(),
    )
    make_deal(
        client,
        "Won lately",
        organization_id=org["id"],
        stage="won",
        close_date=(TODAY - timedelta(days=90)).isoformat(),
    )
    board = client.get("/api/pipeline").json()
    assert [c["stage"] for c in board["columns"]] == ["new", "qualified", "proposal", "negotiation", "won", "lost"]
    names = {d["name"] for c in board["columns"] for d in c["deals"]}
    assert "Won lately" in names and "Won long ago" not in names
    all_open = client.get("/api/deals", params={"page_size": 100}).json()["items"]
    open_count = sum(1 for d in all_open if d["stage"] not in ("won", "lost"))
    assert board["open"]["count"] == open_count
    for column in board["columns"]:
        assert column["count"] == len(column["deals"])
        assert column["value_cents"] == sum(d["value_cents"] for d in column["deals"])
        positions = [d["position"] for d in column["deals"]]
        assert positions == sorted(positions)
    open_columns = [c for c in board["columns"] if not c["closed"]]
    assert board["open"]["value_cents"] == sum(c["value_cents"] for c in open_columns)
    weighted = sum(d["value_cents"] * d["probability"] for c in open_columns for d in c["deals"])
    assert board["open"]["expected_cents"] == (weighted + 50) // 100


# Activities


def test_activity_log_edit_and_delete(client):
    ana = make_contact(client, "Ana")
    created = client.post(
        "/api/activities",
        json={
            "kind": "call",
            "description": "Called",
            "contact_id": ana["id"],
            "follow_up_date": "2026-12-05",
            "occurred_at": "2026-12-01T10:30:00-06:00",
        },
    )
    assert created.status_code == 201
    activity = created.json()
    assert activity["occurred_at"] == "2026-12-01T16:30:00Z"
    assert activity["follow_up_done"] is False
    done = client.patch(f"/api/activities/{activity['id']}", json={"follow_up_done": True}).json()
    assert done["follow_up_done"] is True and done["description"] == "Called"
    assert client.delete(f"/api/activities/{activity['id']}").status_code == 204
    assert client.get(f"/api/contacts/{ana['id']}").json()["timeline"] == []
    assert client.delete(f"/api/activities/{activity['id']}").status_code == 404


def test_a_blank_follow_up_done_changes_nothing(client):
    """The column can't be empty, so a null from the API is ignored, as for a contact's status."""
    ana = make_contact(client, "Ana")
    activity = client.post(
        "/api/activities",
        json={"kind": "note", "description": "Noted", "contact_id": ana["id"], "follow_up_done": True},
    ).json()
    response = client.patch(f"/api/activities/{activity['id']}", json={"follow_up_done": None, "description": "Edited"})
    assert response.status_code == 200, response.text
    assert response.json()["follow_up_done"] is True
    assert response.json()["description"] == "Edited"


def test_activity_on_a_deal_with_the_box_unticked(client):
    ana = make_contact(client, "Ana")
    deal = make_deal(client, "Rollout", main_contact_id=ana["id"])
    response = client.post(
        "/api/activities",
        json={"kind": "note", "description": "Private", "deal_id": deal["id"], "also_on_contact": False},
    )
    assert response.json()["contact"] is None
    assert client.get(f"/api/contacts/{ana['id']}").json()["timeline"] == []


def test_system_entries_cant_be_edited_or_deleted(client):
    deal = make_deal(client, "Rollout")
    entry = client.post(f"/api/deals/{deal['id']}/move", json={"stage": "proposal"})
    [stage_entry] = client.get(f"/api/deals/{deal['id']}").json()["timeline"]
    assert client.patch(f"/api/activities/{stage_entry['id']}", json={"description": "x"}).status_code == 422
    assert client.delete(f"/api/activities/{stage_entry['id']}").status_code == 422
    assert entry.status_code == 200


# Deletes


def test_links_and_delete(client):
    org = make_org(client, "Acme")
    ana = make_contact(client, "Ana", organization_id=org["id"])
    make_deal(client, "Rollout", organization_id=org["id"], main_contact_id=ana["id"])
    links = client.get(f"/api/organizations/{org['id']}/links").json()
    assert links["name"] == "Acme" and links["has_links"] is True
    assert [c["name"] for c in links["groups"]["contacts"]] == ["Ana"]
    preview = client.post(f"/api/organizations/{org['id']}/delete", json={"mode": "all", "dry_run": True}).json()
    assert preview["linked_records"] == 2
    assert client.get(f"/api/organizations/{org['id']}").status_code == 200  # a preview changes nothing
    result = client.post(f"/api/organizations/{org['id']}/delete", json={"mode": "all"}).json()
    assert result["name"] == "Acme" and result["linked_records"] == 2
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404
    assert client.get(f"/api/organizations/{org['id']}/links").status_code == 404


def test_delete_modes_through_the_api(client):
    deal = make_deal(client, "Rollout")
    client.post("/api/activities", json={"kind": "note", "description": "x", "deal_id": deal["id"]})
    assert client.post(f"/api/deals/{deal['id']}/delete", json={"mode": "everything"}).status_code == 422
    assert client.post(f"/api/widgets/{deal['id']}/delete", json={"mode": "all"}).status_code in (404, 422)
    result = client.post(f"/api/deals/{deal['id']}/delete", json={"mode": "only"}).json()
    assert result["activities_without_link"] == 1


# Dashboard (each person's settings are in test_settings.py)


@pytest.mark.parametrize("range_key", ["3m", "6m", "12m", "ytd"])
def test_dashboard_for_each_range(seeded_client, range_key):
    d = seeded_client.get("/api/dashboard", params={"range": range_key}).json()
    assert d["range"] == range_key
    assert d["deals_won"] > 0 and d["revenue_won_cents"] > 0
    assert sum(m["won"] for m in d["months"]) == d["deals_won"]
    assert sum(m["revenue_won_cents"] for m in d["months"]) == d["revenue_won_cents"]
    assert len(d["follow_ups"]) == 11 and sum(f["overdue"] for f in d["follow_ups"]) == 5
    assert len(d["recent_activity"]) == 10
    values = [s["value_cents"] for s in d["funnel"]]
    assert values == sorted(values, reverse=True)


def test_winning_a_deal_shows_on_the_dashboard(seeded_client):
    before = seeded_client.get("/api/dashboard", params={"range": "3m"}).json()
    deal = make_deal(seeded_client, "Big win", value_cents=5_000_000, stage="negotiation")
    seeded_client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won"})
    after = seeded_client.get("/api/dashboard", params={"range": "3m"}).json()
    assert after["revenue_won_cents"] == before["revenue_won_cents"] + 5_000_000
    assert after["deals_won"] == before["deals_won"] + 1
    assert after["recent_activity"][0]["details"] == {"from": "negotiation", "to": "won"}


# The test-only endpoint


def test_reset_is_not_there_without_the_test_switch(db_path):
    app = create_app(settings_for(db_path, test_mode=False))
    with TestClient(app, base_url=LOCAL) as plain:
        response = plain.post("/api/test/reset")
        emptied = plain.delete("/api/test/products")
    assert response.status_code == 404
    assert emptied.status_code == 404


def test_reset_also_puts_everyones_settings_back(seeded_client):
    """A test's settings must not carry into the next test file; `npm run seed` keeps them (R4)."""
    seeded_client.put("/api/settings", json={"dashboard_range": "ytd"})
    seeded_client.post("/api/test/reset")
    assert seeded_client.get("/api/settings").json()["dashboard_range"] == "6m"


def test_the_products_end_to_end_tests_can_start_with_no_products(seeded_client):
    assert len(seeded_client.get("/api/products").json()) == 12
    assert seeded_client.delete("/api/test/products").status_code == 204
    assert seeded_client.get("/api/products").json() == []
    # The books go with the invoices, and the kept opening balance's entry comes back (R125).
    cash = seeded_client.get("/api/books/balances").json()["accounts"][0]
    opening = seeded_client.get("/api/company").json()["opening_balance_cents"]
    assert (cash["key"], cash["balance_cents"]) == ("cash", str(opening))
    assert seeded_client.post("/api/test/reset").json()["products"] == 12


def test_reset_puts_the_sample_data_back(seeded_client):
    org = make_org(seeded_client, "Temporary")
    counts = seeded_client.post("/api/test/reset").json()
    assert counts["deals"] == 52
    assert seeded_client.get("/api/organizations", params={"q": "temporary"}).json()["total"] == 0
    assert org["id"]
