"""R54: the one server serves the built frontend as well as the API."""

import pytest
from conftest import settings_for, signed_in_client

INDEX = "<!doctype html><title>Accountable</title>"


@pytest.fixture
def built(tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text(INDEX)
    (dist / "assets" / "app-1234.js").write_text("console.log(1)")
    (tmp_path / "secret.txt").write_text("not for the web")
    return dist


@pytest.fixture
def server(db_path, built):
    with signed_in_client(settings_for(db_path, frontend_dist=built)) as client:
        yield client


def test_any_page_address_gets_the_app(server):
    for path in ("/", "/deals/7", "/organizations", "/no/such/page"):
        response = server.get(path)
        assert response.status_code == 200, path
        assert response.text == INDEX
        assert response.headers["cache-control"] == "no-cache"


def test_a_built_file_is_served_as_itself(server):
    response = server.get("/assets/app-1234.js")
    assert response.status_code == 200
    assert response.text == "console.log(1)"


def test_the_api_is_still_the_api(server):
    assert server.get("/api/stages").json()[0]["key"] == "new"
    assert server.get("/api/no-such-route").status_code == 404
    assert server.get("/api/no-such-route").json()["error"]["code"] == "not_found"
    assert server.get("/auth/anything").status_code == 404


def test_nothing_outside_the_build_is_served(server):
    for path in ("/../secret.txt", "/%2e%2e/secret.txt", "/assets/../../secret.txt"):
        assert "not for the web" not in server.get(path).text


def test_without_a_build_only_the_api_answers(client):
    assert client.get("/").status_code == 404
    assert client.get("/api/stages").status_code == 200
