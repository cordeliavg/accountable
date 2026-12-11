"""R2, R3 and Risk 20: first start, restarts, and listening on this computer only."""

import importlib
import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from conftest import SUPABASE_URL, settings_for, signed_in_client, sqlite_url

from accountable.config import HOST, ROOT
from accountable.db import make_engine, metadata

BACKEND = Path(__file__).resolve().parents[1]


def start(path):
    return signed_in_client(settings_for(path))


def test_a_new_database_is_created_and_filled_on_first_start(tmp_path):
    path = tmp_path / "data" / "accountable.db"
    assert not path.exists()
    with start(path) as client:
        assert path.exists()
        assert client.get("/api/deals").json()["total"] == 52
        assert client.get("/api/organizations").json()["total"] == 22


def test_an_existing_database_is_left_as_it_is(tmp_path):
    path = tmp_path / "accountable.db"
    with start(path) as client:
        org = client.post("/api/organizations", json={"name": "Mine"}).json()
        client.post(f"/api/organizations/{org['id']}/delete", json={"mode": "all"})
        assert client.get("/api/organizations").json()["total"] == 22
    with start(path) as client:
        assert client.get("/api/organizations").json()["total"] == 22
        assert client.get("/api/organizations", params={"q": "mine"}).json()["total"] == 0


def test_a_change_is_still_there_after_a_restart(tmp_path):
    path = tmp_path / "accountable.db"
    with start(path) as client:
        deal = client.get("/api/deals", params={"q": "fleet tracking"}).json()["items"][0]
        client.patch(f"/api/deals/{deal['id']}", json={"name": "Fleet tracking, renamed"})
        client.put("/api/settings", json={"dashboard_range": "ytd", "theme": "dark"})
    with start(path) as client:
        assert client.get(f"/api/deals/{deal['id']}").json()["name"] == "Fleet tracking, renamed"
        assert client.get("/api/settings").json() == {"dashboard_range": "ytd", "theme": "dark"}


def test_the_migration_matches_the_tables_in_code(db_path):
    # Every table the app has: the CRM's, in db.py, and each books area's, which areas.py loads.
    importlib.import_module("accountable.areas")
    engine = make_engine(sqlite_url(db_path))
    with engine.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn), metadata)
    engine.dispose()
    assert diff == []


def test_the_dev_command_starts_the_api_on_this_computer_only():
    package = json.loads((ROOT / "package.json").read_text())
    assert package["scripts"]["dev:api"] == "uv run --directory backend python -m accountable.serve"
    assert HOST == "127.0.0.1"
    vite = (ROOT / "frontend" / "vite.config.ts").read_text()
    assert 'host: "127.0.0.1"' in vite


def _lan_address():
    """This computer's address on the local network, if it has one (no traffic is sent)."""
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        probe.connect(("10.255.255.255", 1))
        address = probe.getsockname()[0]
    except OSError:
        return None
    finally:
        probe.close()
    return None if address.startswith("127.") else address


def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def test_the_running_api_cant_be_reached_from_the_network(tmp_path):
    port = _free_port()
    env = {
        **os.environ,
        "ACCOUNTABLE_API_PORT": str(port),
        "DATABASE_URL": sqlite_url(tmp_path / "a.db"),
        "SUPABASE_URL": SUPABASE_URL,
        "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_test",
    }
    env.pop("RENDER", None)
    server = subprocess.Popen(
        [sys.executable, "-m", "accountable.serve"],
        cwd=BACKEND,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", port), timeout=0.2).close()
                break
            except OSError:
                time.sleep(0.1)
        else:
            pytest.fail("the API didn't start")
        lan = _lan_address()
        if lan is None:
            pytest.skip("this computer has no network address to try")
        with pytest.raises(OSError):
            socket.create_connection((lan, port), timeout=0.5).close()
    finally:
        server.terminate()
        server.wait(timeout=10)
