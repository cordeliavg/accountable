"""R47: every API route but the health check needs a valid Supabase token, and the person is
always the token's, never the request's."""

import re

import jwt
import pytest
from conftest import LOCAL, SUPABASE_URL, error_of, headers_for, settings_for
from fastapi.testclient import TestClient

from accountable.auth.standin import ANA, LUIS, StandIn
from accountable.auth.tokens import issuer_for
from accountable.main import create_app


def api_routes(app):
    """Every /api route as (method, path), from the app's own OpenAPI schema, with its path
    parameters filled in, so a new route can't be missed."""
    for path, operations in app.openapi()["paths"].items():
        if not path.startswith("/api") or path == "/api/health":
            continue
        path = re.sub(r"\{[^}]+\}", "1", path.replace("{kind}", "organizations"))
        for method in operations:
            yield method.upper(), path


def bad_tokens(app):
    standin = app.state.standin
    stranger = StandIn(standin.issuer)
    return {
        "no token": None,
        "not a bearer token": "Basic YW5hOnB3",
        "malformed": "Bearer not-a-token",
        "expired": f"Bearer {standin.token_for(ANA, expires_in=-60)}",
        "signed with another key": f"Bearer {stranger.token_for(ANA)}",
        "from another issuer": f"Bearer {standin.token_for(ANA, iss='https://other.supabase.co/auth/v1')}",
        "not a signed-in role": f"Bearer {standin.token_for(ANA, role='anon')}",
        "another audience": f"Bearer {standin.token_for(ANA, aud='someone-else')}",
        "signed with a shared secret": "Bearer "
        + jwt.encode(
            {"sub": ANA.id, "role": "authenticated", "aud": "authenticated", "iss": standin.issuer, "exp": 9e9},
            "a-shared-secret-of-enough-length-for-hs256",
            algorithm="HS256",
        ),
    }


@pytest.fixture
def anonymous(db_path):
    with TestClient(create_app(settings_for(db_path)), base_url=LOCAL) as client:
        client.post("/api/test/reset", headers=headers_for(client.app, ANA))
        yield client


def test_every_route_refuses_every_bad_token_with_no_data(anonymous):
    routes = list(api_routes(anonymous.app))
    assert len(routes) > 15
    for label, header in bad_tokens(anonymous.app).items():
        headers = {"Authorization": header} if header else {}
        for method, path in routes:
            response = anonymous.request(method, path, headers=headers, json={})
            assert response.status_code == 401, (label, method, path, response.text)
            assert error_of(response)["code"] == "not_signed_in", (label, method, path)
            assert "@" not in response.text and "Halden" not in response.text


def test_a_refused_save_changes_nothing(anonymous):
    response = anonymous.post("/api/organizations", json={"name": "Planted"})
    assert response.status_code == 401
    found = anonymous.get("/api/organizations", params={"q": "planted"}, headers=headers_for(anonymous.app, ANA))
    assert found.json()["total"] == 0


def test_the_health_check_needs_no_token(anonymous):
    response = anonymous.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"ok": True}


def test_a_valid_token_is_accepted(anonymous):
    response = anonymous.get("/api/stages", headers=headers_for(anonymous.app, ANA))
    assert response.status_code == 200


def test_the_person_is_the_tokens_never_the_bodys(client):
    """A body that names someone else is ignored: the save is Luis's, whose token it is."""
    pretend = {"id": ANA.id, "name": "Ana Ruiz"}
    body = {"name": "Luis's org", "created_by": pretend, "updated_by": pretend, "by": ANA.id}
    org = client.post("/api/organizations", json=body, headers=headers_for(client.app, LUIS)).json()
    assert org["created_by"] == {"id": LUIS.id, "name": "Luis Ortega"}
    assert org["updated_by"] == {"id": LUIS.id, "name": "Luis Ortega"}


# The project's public keys, fetched from Supabase's JWKS when not in test mode


@pytest.fixture
def supabase_app(db_path, monkeypatch):
    """An app that checks tokens against the project's JWKS, with the fetch replaced so
    nothing reaches the network. It counts the fetches."""
    issuer = issuer_for(SUPABASE_URL)
    signer = StandIn(issuer)
    app = create_app(settings_for(db_path, test_mode=False))
    fetches = []

    def fetch():
        fetches.append(app.state.keys.url)
        return signer.jwks()

    monkeypatch.setattr(app.state.keys.client, "fetch_data", fetch)
    with TestClient(app, base_url=LOCAL) as client:
        yield client, signer, fetches


def test_tokens_are_checked_against_the_projects_jwks_and_the_keys_are_kept(supabase_app):
    client, signer, fetches = supabase_app
    headers = {"Authorization": f"Bearer {signer.token_for(ANA)}"}
    assert client.get("/api/stages", headers=headers).status_code == 200
    assert client.get("/api/stages", headers=headers).status_code == 200
    assert fetches == [f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json"]


def test_a_token_from_another_project_is_refused(supabase_app):
    client, _signer, _fetches = supabase_app
    stranger = StandIn(issuer_for(SUPABASE_URL))
    response = client.get("/api/stages", headers={"Authorization": f"Bearer {stranger.token_for(ANA)}"})
    assert response.status_code == 401


def test_when_supabases_keys_cant_be_reached_it_says_so(supabase_app, monkeypatch):
    client, signer, _fetches = supabase_app

    def unreachable():
        raise jwt.PyJWKClientConnectionError("Fail to fetch data from the url")

    monkeypatch.setattr(client.app.state.keys.client, "fetch_data", unreachable)
    response = client.get("/api/stages", headers={"Authorization": f"Bearer {signer.token_for(ANA)}"})
    assert response.status_code == 503
    assert error_of(response)["code"] == "sign_in_unavailable"


def test_the_stand_ins_routes_dont_exist_outside_test_mode(supabase_app):
    client, signer, _fetches = supabase_app
    assert client.post("/auth/v1/token?grant_type=password", json={}).status_code == 404
    headers = {"Authorization": f"Bearer {signer.token_for(ANA)}"}
    assert client.post("/api/test/reset", headers=headers).status_code == 404
