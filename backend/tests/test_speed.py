"""R42: with 5,000 contacts, 5,000 deals and 20,000 activities, each answer takes under
1 second, taking the median of 5 runs."""

import statistics
import time

import pytest
from conftest import LOCAL
from fastapi.testclient import TestClient

from accountable import clock
from accountable.config import Settings
from accountable.db import make_engine
from accountable.main import create_app
from accountable.migrate import upgrade
from accountable.seed import volume

LIMIT_SECONDS = 1.0
# Coverage's tracing slows the timed requests (/api/pipeline took 1.88 s under it), and the limits measure the app.
pytestmark = pytest.mark.no_cover


@pytest.fixture(scope="module")
def big_client(tmp_path_factory):
    path = tmp_path_factory.mktemp("volume") / "volume.db"
    engine = make_engine(path)
    upgrade(engine)
    with engine.begin() as conn:
        volume.fill(conn, clock.today(), clock.now())
    engine.dispose()
    with TestClient(create_app(Settings(db_path=path, api_port=0, test_mode=False)), base_url=LOCAL) as client:
        yield client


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
