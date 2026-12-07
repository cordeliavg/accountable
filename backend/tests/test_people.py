"""R48: people are added and kept up to date from their tokens, and shown by name or email."""

from dataclasses import replace

from conftest import LOCAL, settings_for
from fastapi.testclient import TestClient
from sqlalchemy import select

from accountable.auth.person import person_from_claims
from accountable.auth.standin import ANA, LUIS, SAM
from accountable.db import users
from accountable.main import create_app


def call_as(client, person, path="/api/me"):
    token = client.app.state.standin.token_for(person)
    return client.get(path, headers={"Authorization": f"Bearer {token}"})


def stored_people(engine):
    with engine.connect() as conn:
        return {r.id: (r.email, r.display_name) for r in conn.execute(select(users))}


def test_a_person_is_added_on_their_first_request(db_path, engine):
    with TestClient(create_app(settings_for(db_path)), base_url=LOCAL) as client:
        assert stored_people(engine) == {}
        call_as(client, ANA)
        call_as(client, ANA)
        call_as(client, SAM)
    assert stored_people(engine) == {
        ANA.id: ("ana@example.com", "Ana Ruiz"),
        SAM.id: ("sam@example.com", None),
    }


def test_a_new_email_or_display_name_is_saved_when_the_token_shows_it(db_path, engine):
    with TestClient(create_app(settings_for(db_path)), base_url=LOCAL) as client:
        call_as(client, LUIS)
        call_as(client, replace(LUIS, display_name="Luis O. Ortega", email="luis.ortega@example.com"))
        me = call_as(client, replace(LUIS, display_name="Luis O. Ortega", email="luis.ortega@example.com")).json()
    assert stored_people(engine)[LUIS.id] == ("luis.ortega@example.com", "Luis O. Ortega")
    assert me["display_name"] == "Luis O. Ortega"


def test_me_says_who_is_signed_in(client):
    assert client.get("/api/me").json() == {"id": ANA.id, "email": "ana@example.com", "display_name": "Ana Ruiz"}
    assert call_as(client, SAM).json() == {"id": SAM.id, "email": "sam@example.com", "display_name": None}


def test_a_person_is_shown_by_display_name_or_else_email():
    ana = person_from_claims({"sub": "1", "email": "ana@example.com", "user_metadata": {"display_name": " Ana "}})
    assert (ana.display_name, ana.name) == ("Ana", "Ana")
    for metadata in ({}, {"display_name": "   "}, {"display_name": 7}, None):
        sam = person_from_claims({"sub": "2", "email": "sam@example.com", "user_metadata": metadata})
        assert (sam.display_name, sam.name) == (None, "sam@example.com")
