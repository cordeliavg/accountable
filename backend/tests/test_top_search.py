"""R52: the top-bar search finds organizations, contacts and deals by part of their name."""

import statistics
import time

import pytest
from conftest import settings_for, signed_in_client, sqlite_url

from accountable import clock
from accountable.db import make_engine
from accountable.migrate import upgrade
from accountable.seed import volume


def search(client, q):
    response = client.get("/api/search", params={"q": q})
    assert response.status_code == 200, response.text
    return response.json()


def names(found, kind):
    return [item["name"] for item in found[kind]["items"]]


def test_part_of_a_name_in_any_case_finds_each_kind(seeded_client):
    found = search(seeded_client, "HALDEN")
    assert "Halden Logistics" in names(found, "organizations")
    assert names(search(seeded_client, "whitf"), "contacts") == ["Dana Whitfield"]
    assert search(seeded_client, "racking")["deals"]["total"] >= 1


def test_accents_are_ignored_both_ways(seeded_client):
    assert names(search(seeded_client, "mexico"), "organizations") == ["Casa Solana México"]
    assert names(search(seeded_client, "MÉXICO"), "organizations") == ["Casa Solana México"]


def test_every_word_must_match_in_any_order(client):
    for name in ("Blue Harbor Freight", "Blue Sky Freight", "Harbor Supplies"):
        client.post("/api/organizations", json={"name": name})
    assert names(search(client, "freight blue"), "organizations") == ["Blue Harbor Freight", "Blue Sky Freight"]
    assert names(search(client, "harbor freight"), "organizations") == ["Blue Harbor Freight"]


def test_at_most_five_of_each_sorted_by_name_with_the_total(client):
    for i in (7, 3, 9, 1, 5, 2, 8):
        client.post("/api/organizations", json={"name": f"Northwind {i}"})
    found = search(client, "northwind")["organizations"]
    assert found["total"] == 7
    assert [i["name"] for i in found["items"]] == [
        "Northwind 1",
        "Northwind 2",
        "Northwind 3",
        "Northwind 5",
        "Northwind 7",
    ]


def test_each_result_has_what_its_muted_line_shows(client):
    org = client.post("/api/organizations", json={"name": "Quill Labs", "industry": "Software"}).json()
    client.post("/api/contacts", json={"name": "Quill Person", "organization_id": org["id"]})
    body = {"name": "Quill deal", "organization_id": org["id"], "stage": "proposal", "value_cents": 1}
    client.post("/api/deals", json=body)
    found = search(client, "quill")
    assert found["organizations"]["items"][0]["industry"] == "Software"
    assert found["contacts"]["items"][0]["organization"] == {"id": org["id"], "name": "Quill Labs"}
    deal = found["deals"]["items"][0]
    assert (deal["stage"], deal["organization"]["name"]) == ("proposal", "Quill Labs")


def test_wildcards_are_taken_as_text(client):
    client.post("/api/organizations", json={"name": "100% Growth"})
    client.post("/api/organizations", json={"name": "1000 Growth"})
    client.post("/api/organizations", json={"name": "A_B Co"})
    client.post("/api/organizations", json={"name": "AxB Co"})
    assert names(search(client, "100%"), "organizations") == ["100% Growth"]
    assert names(search(client, "a_b"), "organizations") == ["A_B Co"]


def test_only_names_are_searched(seeded_client):
    """An industry or an email isn't a name, unlike in the tables' own search (R7)."""
    assert search(seeded_client, "logistics")["contacts"]["total"] == 0
    assert search(seeded_client, "@")["contacts"]["total"] == 0


@pytest.mark.parametrize("q", ["", "   "])
def test_an_empty_search_finds_nothing(seeded_client, q):
    found = search(seeded_client, q)
    assert all(found[kind] == {"items": [], "total": 0} for kind in ("organizations", "contacts", "deals"))


@pytest.mark.no_cover
def test_it_answers_in_under_a_second_at_the_r42_volumes(tmp_path):
    """R42, taking the median of 5 runs, as test_speed.py does."""
    path = tmp_path / "volume.db"
    engine = make_engine(sqlite_url(path))
    upgrade(engine)
    with engine.begin() as conn:
        volume.fill(conn, clock.today(), clock.now())
    engine.dispose()
    with signed_in_client(settings_for(path)) as client:
        for q in ("a", "atlas", "atlas 4"):
            times = []
            for _ in range(5):
                start = time.perf_counter()
                assert client.get("/api/search", params={"q": q}).status_code == 200
                times.append(time.perf_counter() - start)
            assert statistics.median(times) < 1.0, (q, times)
