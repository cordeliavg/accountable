"""The API answers only to this computer's own names, and on Render to its own (Risk 20, R54).

A web page on another site must not be able to reach the API by pointing its own domain
at 127.0.0.1 (DNS rebinding). The Host header says which name the browser used; only
127.0.0.1 and localhost are accepted, on any port, plus RENDER_EXTERNAL_HOSTNAME when set.
"""

import pytest
from conftest import LOCAL, error_of, headers_for, settings_for
from fastapi.testclient import TestClient

from accountable.auth.standin import ANA
from accountable.main import create_app


@pytest.mark.parametrize(
    "host", ["attacker.example", "attacker.example:8000", "127.0.0.1.attacker.example", "evil-localhost"]
)
def test_a_foreign_host_is_refused_with_no_data(seeded_client, host):
    response = seeded_client.get("/api/contacts", headers={"Host": host})
    assert response.status_code == 400
    error = error_of(response)
    assert error["code"] == "invalid_host"
    assert "@" not in response.text  # no contact emails in the answer


def test_a_foreign_host_cannot_change_anything(seeded_client):
    before = seeded_client.get("/api/organizations").json()["total"]
    response = seeded_client.post("/api/organizations", json={"name": "Planted"}, headers={"Host": "attacker.example"})
    assert response.status_code == 400
    assert seeded_client.get("/api/organizations").json()["total"] == before


@pytest.mark.parametrize("host", ["127.0.0.1:8000", "localhost:5173", "LOCALHOST", "127.0.0.1"])
def test_this_computers_own_names_are_accepted(seeded_client, host):
    response = seeded_client.get("/api/contacts", headers={"Host": host})
    assert response.status_code == 200
    assert response.json()["total"] > 0


def test_the_health_check_also_needs_a_local_host(seeded_client):
    assert seeded_client.get("/api/health", headers={"Host": "attacker.example"}).status_code == 400
    assert seeded_client.get("/api/health", headers={"Host": "localhost:8000"}).status_code == 200


def test_the_refusal_names_the_web_apps_own_port(db_path, monkeypatch):
    # Review 2026-12-03: the message said 5173 even when ACCOUNTABLE_WEB_PORT moved the app (R1).
    from accountable.config import get_settings

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("SUPABASE_URL", "https://testproject.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    monkeypatch.setenv("ACCOUNTABLE_WEB_PORT", "5199")
    with TestClient(create_app(get_settings()), base_url="http://127.0.0.1") as client:
        response = client.get("/api/health", headers={"Host": "attacker.example"})
    assert response.status_code == 400
    assert "http://localhost:5199" in error_of(response)["message"]


RENDER_HOST = "accountable-abcd.onrender.com"


def test_the_render_name_is_accepted_when_render_sets_it(db_path):
    app = create_app(settings_for(db_path, render_host=RENDER_HOST))
    with TestClient(app, base_url=LOCAL, headers=headers_for(app, ANA)) as client:
        response = client.get("/api/stages", headers={"Host": RENDER_HOST})
        assert response.status_code == 200
        assert client.get("/api/stages", headers={"Host": "other-app.onrender.com"}).status_code == 400


def test_the_render_name_is_refused_when_its_not_set(client):
    assert client.get("/api/stages", headers={"Host": RENDER_HOST}).status_code == 400
