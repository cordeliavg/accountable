"""Who added and last changed a row, as the API shows them: `{id, name}`, or null for the
sample data (R48, R49). The name is the display name, or the email when there's none."""

from typing import Any

from sqlalchemy import Table, select
from sqlalchemy.engine import Connection
from sqlalchemy.sql import Select

from accountable.db import users

ROLES = ("created_by", "updated_by")


def person_ref(person_id: str | None, display_name: str | None, email: str | None) -> dict[str, Any] | None:
    if person_id is None:
        return None
    return {"id": person_id, "name": display_name or email}


def with_people(query: Select, table: Table) -> Select:
    """Adds the names of the people who added and last changed each row of `table`."""
    for role in ROLES:
        person = users.alias(f"{table.name}_{role}")
        query = query.outerjoin(person, person.c.id == table.c[role]).add_columns(
            person.c.display_name.label(f"{role}_display_name"),
            person.c.email.label(f"{role}_email"),
        )
    return query


def people_of(row: Any) -> dict[str, Any]:
    """`created_by` and `updated_by` for a row selected `with_people`."""
    return {
        role: person_ref(getattr(row, role), getattr(row, f"{role}_display_name"), getattr(row, f"{role}_email"))
        for role in ROLES
    }


def people_for(conn: Connection, row: Any) -> dict[str, Any]:
    """`created_by` and `updated_by` for one row read on its own."""
    ids = {row[role] for role in ROLES} - {None}
    found = {r.id: r for r in conn.execute(select(users).where(users.c.id.in_(ids)))} if ids else {}
    refs: dict[str, Any] = {}
    for role in ROLES:
        person = found.get(row[role])
        refs[role] = person_ref(row[role], person.display_name, person.email) if person else None
    return refs
