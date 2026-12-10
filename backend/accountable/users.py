"""The people, as the books areas' code reads them, copied from the course's `users.py` and cut
down to what that code uses.

`users` is this app's own table, where a person's name is `display_name` (R48). The course's
made-up teammates aren't brought: its sample data is put down to nobody, so it shows as
"Sample data" like the rest (R49), and no made-up person is ever added to the team's users.
"""

from pydantic import BaseModel
from sqlalchemy import Connection

from accountable.db import users

__all__ = ["Person", "add_missing_teammates", "name_of", "person", "teammate", "users"]


class Person(BaseModel):
    """Who added or changed something, as replies carry it."""

    id: str
    name: str


def name_of(name: str | None, email: str) -> str:
    """The display name, or the email for someone with none."""
    return (name or "").strip() or email


def person(id: str | None, name: str | None, email: str | None) -> Person | None:
    """A reply's person, or None for the sample data (R49)."""
    if id is None or email is None:
        return None
    return Person(id=id, name=name_of(name, email))


def teammate(_number: int) -> str | None:
    """Who a numbered sample record is put down to: nobody, here (R49)."""
    return None


def add_missing_teammates(_conn: Connection) -> None:
    """The course adds its made-up teammates here. This app has none, so it does nothing."""
