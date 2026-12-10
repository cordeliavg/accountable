"""R42: with 5,000 contacts, 5,000 deals, 20,000 activities and 2,000 products, each answer
takes under 1 second, taking the median of 5 runs."""

import statistics
import time

import pytest
from conftest import settings_for, signed_in_client, sqlite_url
from sqlalchemy import insert

from accountable import clock
from accountable.db import make_engine
from accountable.migrate import upgrade
from accountable.products.tables import name_key, products
from accountable.seed import volume

LIMIT_SECONDS = 1.0
# Coverage's tracing slows the timed requests (/api/pipeline took 1.88 s under it), and the limits measure the app.
pytestmark = pytest.mark.no_cover


@pytest.fixture(scope="module")
def big_client(tmp_path_factory):
    path = tmp_path_factory.mktemp("volume") / "volume.db"
    engine = make_engine(sqlite_url(path))
    upgrade(engine)
    with engine.begin() as conn:
        volume.fill(conn, clock.today(), clock.now())
        conn.execute(insert(products), [_product(i) for i in range(PRODUCTS)])
    engine.dispose()
    with signed_in_client(settings_for(path)) as client:
        yield client


PRODUCTS = 2_000


def _product(i: int) -> dict:
    name = f"Product {i} {volume.WORDS[i % len(volume.WORDS)]}"
    return {
        "name": name,
        "name_key": name_key(name),
        "description": "A product of the large price list",
        "unit_price_cents": 100 * (i + 1),
        "active": i % 10 != 0,
        "created_at": clock.now(),
    }


def median_seconds(call, runs=5):
    times = []
    for _ in range(runs):
        start = time.perf_counter()
        response = call()
        times.append(time.perf_counter() - start)
        assert response.status_code == 200, response.text
    return statistics.median(times)


TABLE_REQUESTS = [
    (path, params)
    for path, sorts in (
        ("/api/organizations", ("name", "contacts", "open_value")),
        ("/api/contacts", ("name", "organization", "status")),
        ("/api/deals", ("name", "organization", "main_contact", "value", "close_date")),
    )
    for params in (
        {},
        {"q": "garcia"},
        {"q": "atlas project 4"},
        {"page": 50},
        *({"sort": s, "order": "desc"} for s in sorts),
    )
] + [("/api/contacts", {"status": "customer", "sort": "organization"}), ("/api/deals", {"stage": "won", "q": "summit"})]


@pytest.mark.parametrize("path, params", TABLE_REQUESTS)
def test_tables_list_search_and_sort(big_client, path, params):
    assert median_seconds(lambda: big_client.get(path, params=params)) < LIMIT_SECONDS


@pytest.mark.parametrize("range_key", ["3m", "6m", "12m", "ytd"])
def test_dashboard(big_client, range_key):
    assert median_seconds(lambda: big_client.get("/api/dashboard", params={"range": range_key})) < LIMIT_SECONDS


def test_pipeline(big_client):
    assert median_seconds(lambda: big_client.get("/api/pipeline")) < LIMIT_SECONDS


def test_record_pages(big_client):
    assert median_seconds(lambda: big_client.get("/api/contacts/17")) < LIMIT_SECONDS
    assert median_seconds(lambda: big_client.get("/api/deals/17")) < LIMIT_SECONDS
    assert median_seconds(lambda: big_client.get("/api/organizations/17")) < LIMIT_SECONDS


def test_move(big_client):
    board = big_client.get("/api/pipeline").json()
    proposal = next(c for c in board["columns"] if c["stage"] == "proposal")["deals"]
    moving = next(c for c in board["columns"] if c["stage"] == "new")["deals"][:5]
    targets = iter(moving)
    stages_cycle = iter(["proposal", "negotiation", "qualified", "proposal", "new"])

    def move():
        deal = next(targets)
        return big_client.post(
            f"/api/deals/{deal['id']}/move", json={"stage": next(stages_cycle), "before_id": None, "after_id": None}
        )

    assert proposal
    assert median_seconds(move) < LIMIT_SECONDS


COPILOT_LISTS = [
    ("/api/follow-ups", {}),
    ("/api/follow-ups", {"overdue": "true"}),
    ("/api/follow-ups", {"due_from": "2026-12-01", "due_to": "2026-12-31", "page": 3}),
    ("/api/deals", {"open": "true", "sort": "value", "order": "desc"}),
    ("/api/deals", {"close_from": "2026-12-01", "close_to": "2026-12-31"}),
    ("/api/deals", {"late": "true"}),
    ("/api/deals", {"idle_days": 30}),
    ("/api/deals", {"idle_days": 30, "q": "atlas", "sort": "close_date"}),
    ("/api/contacts", {"idle_days": 30}),
    ("/api/contacts", {"idle_days": 60, "status": "lead", "sort": "organization"}),
]


@pytest.mark.parametrize("path, params", COPILOT_LISTS)
def test_the_follow_ups_list_and_the_copilots_filters(big_client, path, params):
    """R42 and R59: the follow-ups list and each new filter answer under 1 second too."""
    assert median_seconds(lambda: big_client.get(path, params=params)) < LIMIT_SECONDS


def test_the_products_list_with_two_thousand_products(big_client):
    reply = big_client.get("/api/products")
    assert len(reply.json()) == PRODUCTS
    assert median_seconds(lambda: big_client.get("/api/products")) < LIMIT_SECONDS
