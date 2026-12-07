"""A stand-in for Supabase Auth, for `npm run dev:offline`, the end-to-end tests and pytest (R55).

It answers the requests supabase-js makes to sign in with a password, renew a session, read
the user and sign out, at the paths Supabase Auth uses, and gives its public key at the same
JWKS path. Its tokens are signed with a key made when it starts, and the backend checks them
exactly as it checks Supabase's. It's mounted only in test mode, which runs only on SQLite
(config.Settings), so it can never sign anyone in to the team's data.

The people and their passwords are made up for this and belong to nobody. e2e/people.ts
lists the same ones.
"""

import secrets
import time
from dataclasses import dataclass
from typing import Any

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse
from jwt.algorithms import ECAlgorithm

from accountable.auth.tokens import AUDIENCE, verify

TOKEN_SECONDS = 3600


@dataclass(frozen=True)
class StandinPerson:
    id: str
    email: str
    password: str
    display_name: str | None


PEOPLE = (
    StandinPerson("6f1d2c4a-1b0e-4c8e-9a51-0a0000000001", "ana@example.com", "sample-ana", "Ana Ruiz"),
    StandinPerson("6f1d2c4a-1b0e-4c8e-9a51-0a0000000002", "luis@example.com", "sample-luis", "Luis Ortega"),
    StandinPerson("6f1d2c4a-1b0e-4c8e-9a51-0a0000000003", "sam@example.com", "sample-sam", None),
)
ANA, LUIS, SAM = PEOPLE


def describe_people() -> str:
    lines = ["Sign in as one of these made-up people (test mode, no Supabase):"]
    lines += [f"  {p.email}  password {p.password}  ({p.display_name or 'no display name'})" for p in PEOPLE]
    return "\n".join(lines)


def _auth_error(status: int, code: str, message: str) -> JSONResponse:
    # Supabase Auth's error shape, which supabase-js reads: a code, and the message as `msg`.
    return JSONResponse({"code": code, "error_code": code, "msg": message}, status_code=status)


class StandIn:
    """One stand-in: its signing key, its sessions, and the routes that serve them."""

    def __init__(self, issuer: str):
        self.issuer = issuer
        self.kid = f"standin-{secrets.token_hex(4)}"
        self._private_key = ec.generate_private_key(ec.SECP256R1())
        self._public_key = self._private_key.public_key()
        # refresh token -> (person, session id); a session is one sign-in on one browser.
        self._refresh_tokens: dict[str, tuple[StandinPerson, str]] = {}

    # The key, as the backend's KeySource and as Supabase's JWKS

    def signing_key(self, token: str) -> Any:
        if jwt.get_unverified_header(token).get("kid") != self.kid:
            raise jwt.InvalidKeyError("Not signed with the stand-in's key")
        return self._public_key

    def jwks(self) -> dict[str, Any]:
        key = ECAlgorithm.to_jwk(self._public_key, as_dict=True)
        return {"keys": [{**key, "kid": self.kid, "alg": "ES256", "use": "sig"}]}

    # Tokens and sessions

    def token_for(self, person: StandinPerson, expires_in: int = TOKEN_SECONDS, **claims: Any) -> str:
        """An access token like Supabase's. `claims` replaces any of them, for the tests."""
        now = int(time.time())
        payload = {
            "sub": person.id,
            "email": person.email,
            "role": AUDIENCE,
            "aud": AUDIENCE,
            "iss": self.issuer,
            "iat": now,
            "exp": now + expires_in,
            "user_metadata": {"display_name": person.display_name} if person.display_name else {},
            "session_id": "test-session",
            **claims,
        }
        return jwt.encode(payload, self._private_key, algorithm="ES256", headers={"kid": self.kid})

    def _session(self, person: StandinPerson, session_id: str | None = None) -> dict[str, Any]:
        session_id = session_id or secrets.token_hex(8)
        refresh_token = secrets.token_urlsafe(24)
        self._refresh_tokens[refresh_token] = (person, session_id)
        return {
            "access_token": self.token_for(person, session_id=session_id),
            "token_type": "bearer",
            "expires_in": TOKEN_SECONDS,
            "expires_at": int(time.time()) + TOKEN_SECONDS,
            "refresh_token": refresh_token,
            "user": _user(person),
        }

    def _sign_in(self, body: dict[str, Any]) -> JSONResponse:
        email = str(body.get("email") or "").strip().lower()
        password = str(body.get("password") or "")
        person = next((p for p in PEOPLE if p.email == email), None)
        if person is None or not secrets.compare_digest(person.password, password):
            return _auth_error(400, "invalid_credentials", "Invalid login credentials")
        return JSONResponse(self._session(person))

    def _renew(self, body: dict[str, Any]) -> JSONResponse:
        found = self._refresh_tokens.pop(str(body.get("refresh_token") or ""), None)
        if found is None:
            return _auth_error(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found")
        person, session_id = found
        return JSONResponse(self._session(person, session_id))

    def _claims_in(self, request: Request) -> dict[str, Any] | None:
        scheme, _, token = request.headers.get("authorization", "").partition(" ")
        if scheme.lower() != "bearer":
            return None
        try:
            return verify(token.strip(), self, self.issuer)
        except jwt.PyJWTError:
            return None

    def _sign_out(self, claims: dict[str, Any], scope: str) -> None:
        """`local` ends this session only, as supabase-js's signOut({scope: "local"}); `global` all of the person's."""
        for token, (person, session_id) in list(self._refresh_tokens.items()):
            if person.id == claims["sub"] and (scope == "global" or session_id == claims.get("session_id")):
                del self._refresh_tokens[token]

    def router(self) -> APIRouter:
        router = APIRouter(prefix="/auth/v1", tags=["sign-in stand-in"])

        @router.post("/token")
        async def token(request: Request, grant_type: str = ""):
            body = await _json(request)
            if grant_type == "password":
                return self._sign_in(body)
            if grant_type == "refresh_token":
                return self._renew(body)
            return _auth_error(400, "unsupported_grant_type", "Only password and refresh_token are supported")

        @router.get("/user")
        def user(request: Request):
            claims = self._claims_in(request)
            person = next((p for p in PEOPLE if claims and p.id == claims["sub"]), None)
            if person is None:
                return _auth_error(401, "bad_jwt", "Invalid token")
            return _user(person)

        @router.post("/logout")
        def logout(request: Request, scope: str = "global"):
            claims = self._claims_in(request)
            if claims is not None:
                self._sign_out(claims, scope)
            return Response(status_code=204)

        @router.get("/.well-known/jwks.json")
        def jwks():
            return self.jwks()

        return router


def _user(person: StandinPerson) -> dict[str, Any]:
    return {
        "id": person.id,
        "aud": AUDIENCE,
        "role": AUDIENCE,
        "email": person.email,
        "app_metadata": {"provider": "email", "providers": ["email"]},
        "user_metadata": {"display_name": person.display_name} if person.display_name else {},
        "created_at": "2026-12-01T00:00:00Z",
    }


async def _json(request: Request) -> dict[str, Any]:
    try:
        body = await request.json()
    except ValueError:
        return {}
    return body if isinstance(body, dict) else {}
