"""R66: the stand-in for OpenRouter exists only in test mode, and starts each test file ready."""

from conftest import LOCAL, settings_for, signed_in_client
from copilot_helpers import set_state
from fastapi.testclient import TestClient

from accountable.main import create_app

INDEX = "<!doctype html><title>Accountable</title>"


def test_the_standin_and_its_state_endpoint_are_missing_outside_test_mode(db_path):
    with TestClient(create_app(settings_for(db_path, test_mode=False)), base_url=LOCAL) as client:
        assert client.get("/openrouter/api/v1/key").status_code == 404
        assert client.post("/openrouter/api/v1/chat/completions", json={}).status_code == 404
        assert client.post("/api/test/openrouter", json={"state": "no_key"}).status_code == 404
        assert not hasattr(client.app.state, "openrouter_standin")


def test_outside_test_mode_the_copilot_calls_openrouter_with_the_settings(db_path):
    settings = settings_for(db_path, test_mode=False, openrouter_api_key=None, openrouter_model="x/y")
    with TestClient(create_app(settings), base_url=LOCAL) as client:
        openrouter = client.app.state.copilot.openrouter
        assert openrouter.base_url == "https://openrouter.ai/api/v1"
        assert (openrouter.model, openrouter.key_set) == ("x/y", False)


def test_reset_puts_the_standin_back_to_ready(client):
    set_state(client, "no_key")
    assert client.get("/api/copilot/status").json()["key_set"] is False
    assert client.post("/api/test/reset").status_code == 200
    assert client.app.state.openrouter_standin.state == "ready"
    assert client.get("/api/copilot/status").json()["key_set"] is True


def test_an_unknown_state_is_refused(client):
    assert client.post("/api/test/openrouter", json={"state": "melted"}).status_code == 422


def test_the_standins_paths_never_get_the_frontend(db_path, tmp_path):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text(INDEX)
    with signed_in_client(settings_for(db_path, frontend_dist=dist)) as client:
        assert client.get("/").text == INDEX
        for path in ("/openrouter/no-such-path", "/openrouter/api/v1/models"):
            response = client.get(path)
            assert response.status_code == 404, path
            assert response.text != INDEX


def test_the_standin_refuses_a_request_without_its_key(client):
    response = client.get("/openrouter/api/v1/key", headers={"Authorization": "Bearer sk-or-v1-other"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == 401
