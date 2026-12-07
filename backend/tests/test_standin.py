"""R55: the stand-in for Supabase Auth answers what supabase-js asks, as Supabase Auth does."""

from conftest import SUPABASE_URL

from accountable.auth.standin import ANA, PEOPLE, SAM
from accountable.auth.tokens import issuer_for, verify


def sign_in(client, email, password):
    return client.post("/auth/v1/token?grant_type=password", json={"email": email, "password": password})


def test_each_person_signs_in_with_their_password(client):
    for person in PEOPLE:
        response = sign_in(client, person.email, person.password)
        assert response.status_code == 200, person.email
        session = response.json()
        assert session["token_type"] == "bearer" and session["expires_in"] == 3600
        assert session["user"]["id"] == person.id and session["user"]["email"] == person.email
        claims = verify(session["access_token"], client.app.state.standin, issuer_for(SUPABASE_URL))
        assert claims["sub"] == person.id


def test_the_email_is_matched_in_any_case(client):
    assert sign_in(client, "  ANA@example.com ", ANA.password).status_code == 200


def test_a_wrong_password_or_unknown_email_is_refused_as_supabase_does(client):
    for email, password in ((ANA.email, "wrong"), ("nobody@example.com", ANA.password), (ANA.email, "")):
        response = sign_in(client, email, password)
        assert response.status_code == 400
        assert response.json() == {
            "code": "invalid_credentials",
            "error_code": "invalid_credentials",
            "msg": "Invalid login credentials",
        }


def test_a_session_is_renewed_once_per_refresh_token(client):
    first = sign_in(client, ANA.email, ANA.password).json()
    renew = {"refresh_token": first["refresh_token"]}
    second = client.post("/auth/v1/token?grant_type=refresh_token", json=renew)
    assert second.status_code == 200
    assert second.json()["refresh_token"] != first["refresh_token"]
    again = client.post("/auth/v1/token?grant_type=refresh_token", json=renew)
    assert again.status_code == 400 and again.json()["code"] == "refresh_token_not_found"


def test_the_user_and_signing_out(client):
    session = sign_in(client, SAM.email, SAM.password).json()
    headers = {"Authorization": f"Bearer {session['access_token']}"}
    user = client.get("/auth/v1/user", headers=headers).json()
    assert user["email"] == SAM.email and user["user_metadata"] == {}
    assert client.get("/auth/v1/user", headers={"Authorization": "Bearer not-a-token"}).status_code == 401

    other_browser = sign_in(client, SAM.email, SAM.password).json()
    assert client.post("/auth/v1/logout?scope=local", headers=headers).status_code == 204
    renewed = client.post("/auth/v1/token?grant_type=refresh_token", json={"refresh_token": session["refresh_token"]})
    assert renewed.status_code == 400
    # Signing out of one browser leaves the person's other sessions alone, as Supabase does.
    elsewhere = {"refresh_token": other_browser["refresh_token"]}
    assert client.post("/auth/v1/token?grant_type=refresh_token", json=elsewhere).status_code == 200


def test_signing_out_everywhere_ends_every_session(client):
    first = sign_in(client, ANA.email, ANA.password).json()
    second = sign_in(client, ANA.email, ANA.password).json()
    headers = {"Authorization": f"Bearer {first['access_token']}"}
    assert client.post("/auth/v1/logout?scope=global", headers=headers).status_code == 204
    for session in (first, second):
        renew = {"refresh_token": session["refresh_token"]}
        assert client.post("/auth/v1/token?grant_type=refresh_token", json=renew).status_code == 400


def test_its_public_key_is_at_the_jwks_path(client):
    keys = client.get("/auth/v1/.well-known/jwks.json").json()["keys"]
    assert [(k["kid"], k["alg"], k["kty"]) for k in keys] == [(client.app.state.standin.kid, "ES256", "EC")]
    assert "d" not in keys[0]  # the public half only
