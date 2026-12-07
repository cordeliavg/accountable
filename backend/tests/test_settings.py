"""R51: the theme and the dashboard range belong to each person."""

import pytest
from conftest import error_of, headers_for

from accountable.auth.standin import LUIS, SAM

DEFAULTS = {"dashboard_range": "6m", "theme": "system"}


def test_someone_who_hasnt_chosen_has_system_and_last_6_months(client):
    assert client.get("/api/settings").json() == DEFAULTS
    assert client.get("/api/dashboard").json()["range"] == "6m"


def test_each_setting_is_saved_and_read_back(client):
    for theme in ("dark", "light", "system"):
        assert client.put("/api/settings", json={"theme": theme}).json() == {**DEFAULTS, "theme": theme}
        assert client.get("/api/settings").json()["theme"] == theme
    assert client.put("/api/settings", json={"dashboard_range": "12m"}).json()["dashboard_range"] == "12m"
    assert client.get("/api/dashboard").json()["range"] == "12m"
    assert client.get("/api/dashboard", params={"range": "3m"}).json()["range"] == "3m"


def test_a_put_changes_only_the_settings_it_is_sent(client):
    client.put("/api/settings", json={"theme": "dark"})
    client.put("/api/settings", json={"dashboard_range": "3m"})
    assert client.get("/api/settings").json() == {"dashboard_range": "3m", "theme": "dark"}
    client.put("/api/settings", json={"dashboard_range": "12m", "theme": "light"})
    assert client.get("/api/settings").json() == {"dashboard_range": "12m", "theme": "light"}


def test_one_persons_choice_never_changes_anothers(client):
    luis = headers_for(client.app, LUIS)
    client.put("/api/settings", json={"theme": "dark", "dashboard_range": "ytd"})
    assert client.get("/api/settings", headers=luis).json() == DEFAULTS
    assert client.get("/api/dashboard", headers=luis).json()["range"] == "6m"
    client.put("/api/settings", json={"theme": "light"}, headers=luis)
    assert client.get("/api/settings").json() == {"dashboard_range": "ytd", "theme": "dark"}
    assert client.get("/api/settings", headers=headers_for(client.app, SAM)).json() == DEFAULTS


def test_unknown_values_are_refused(client):
    response = client.put("/api/settings", json={"theme": "blue"})
    assert response.status_code == 422
    assert error_of(response)["fields"] == {"theme": "Choose light, dark or system"}
    assert set(error_of(client.put("/api/settings", json={"dashboard_range": "5y"}))["fields"]) == {"dashboard_range"}
    assert client.get("/api/settings").json() == DEFAULTS


@pytest.mark.parametrize("body", [{}, {"dashboard_range": None, "theme": None}, {"theme": ""}])
def test_a_put_with_no_setting_is_refused(client, body):
    response = client.put("/api/settings", json=body)
    assert response.status_code == 422
    assert "dashboard_range or theme" in error_of(response)["message"]
    assert client.get("/api/settings").json() == DEFAULTS


def test_the_shared_settings_from_before_are_ignored(client, engine):
    """Code from before this change kept one color mode for everyone; nothing reads it now."""
    from accountable.db import settings

    with engine.begin() as conn:
        conn.execute(settings.insert().values(key="dashboard_range", value="ytd"))
    assert client.get("/api/settings").json() == DEFAULTS
