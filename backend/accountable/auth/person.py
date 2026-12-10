"""The signed-in person, taken from their token and never from the request (R47, R48).

Every router but the health check depends on `current_person`. It checks the Bearer token,
keeps the person's `users` row up to date, and gives back who they are. Routers ask for
`person: CurrentPerson` to record who did what.
"""

import logging
from dataclasses import dataclass
from typing import Annotated, Any

import jwt
from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.engine import Connection, Engine

from accountable import clock
from accountable.auth.tokens import KeyFetchFailed, verify
from accountable.db import users, write_transaction
from accountable.errors import NotSignedIn, SignInUnavailable

log = logging.getLogger("accountable")


@dataclass(frozen=True)
class Person:
    id: str
    email: str
    display_name: str | None

    @property
    def name(self) -> str:
        """How the person is shown: their display name, or their email when there's none."""
        return self.display_name or self.email


def shown_name(display_name: str | None, email: str | None) -> str | None:
    return display_name or email


def person_from_claims(claims: dict[str, Any]) -> Person:
    metadata = claims.get("user_metadata")
    display_name = metadata.get("display_name") if isinstance(metadata, dict) else None
    display_name = display_name.strip() if isinstance(display_name, str) else ""
    return Person(id=claims["sub"], email=str(claims.get("email") or ""), display_name=display_name or None)


def bearer_token(request: Request) -> str:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise NotSignedIn()
    return token.strip()


def _save(conn: Connection, person: Person) -> None:
    """Adds the person, or brings their email and display name up to date (R48)."""
    row = conn.execute(select(users.c.email, users.c.display_name).where(users.c.id == person.id)).first()
    now = clock.now()
    if row is None:
        conn.execute(
            users.insert().values(
                id=person.id, email=person.email, display_name=person.display_name, created_at=now, updated_at=now
            )
        )
    elif (row.email, row.display_name) != (person.email, person.display_name):
        conn.execute(
            users.update()
            .where(users.c.id == person.id)
            .values(email=person.email, display_name=person.display_name, updated_at=now)
        )


def remember(engine: Engine, known: dict[str, Person], person: Person) -> None:
    """Saves the person unless this server already saved them as they are now.

    It runs in its own short transaction with the write lock, before the request's own,
    so a person's first requests arriving together add them once.
    """
    if known.get(person.id) == person:
        return
    with write_transaction(engine) as conn:
        _save(conn, person)
    known[person.id] = person


def _log_refusal(request: Request, error: jwt.PyJWTError) -> None:
    try:
        algorithm = jwt.get_unverified_header(bearer_token(request)).get("alg")
    except (jwt.PyJWTError, NotSignedIn):
        algorithm = None
    if algorithm == "HS256":
        # The project still signs with the legacy shared secret, which this app never holds.
        log.error("Refused a token signed with HS256: switch the Supabase project to asymmetric JWT signing keys.")
    else:
        log.info("Refused a token: %s", error)


def current_person(request: Request) -> Person:
    state = request.app.state
    try:
        claims = verify(bearer_token(request), state.keys, state.issuer)
    except KeyFetchFailed as error:
        log.error("Couldn't fetch Supabase's public keys: %s", error)
        raise SignInUnavailable() from error
    except jwt.PyJWTError as error:
        _log_refusal(request, error)
        raise NotSignedIn() from error
    person = person_from_claims(claims)
    remember(state.engine, state.people, person)
    return person


CurrentPerson = Annotated[Person, Depends(current_person)]


def current_user(person: CurrentPerson) -> str:
    """The signed-in person's id, which is how the books areas' routes take who did something."""
    return person.id


CurrentUser = Annotated[str, Depends(current_user)]
