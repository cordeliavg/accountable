"""Creating and changing organizations, contacts and activities.

Deals live in rules/stages.py, because every change to a deal's stage has rules.
Each function takes a connection inside a transaction.
"""

from datetime import date, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.engine import Connection

from accountable import clock
from accountable.db import activities, contacts, deals, insert_one, organizations
from accountable.errors import NotFound, ValidationFailed
from accountable.search import fold, search_text

ORG_FIELDS = ("name", "website", "industry", "notes")
CONTACT_FIELDS = ("name", "email", "phone", "job_title", "organization_id", "status")
ACTIVITY_FIELDS = ("kind", "description", "occurred_at", "follow_up_date", "follow_up_done")
USER_ACTIVITY_KINDS = ("note", "call", "email")


def get_row(conn: Connection, table, record_id: int, label: str):
    row = conn.execute(select(table).where(table.c.id == record_id)).mappings().first()
    if row is None:
        raise NotFound(f"That {label} doesn't exist")
    return row


def require_organization(conn: Connection, organization_id: int | None, field: str = "organization_id") -> None:
    if organization_id is None:
        return
    found = conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).first()
    if found is None:
        raise ValidationFailed({field: "That organization doesn't exist"})


def require_contact(conn: Connection, contact_id: int | None, field: str = "contact_id") -> None:
    if contact_id is None:
        return
    found = conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first()
    if found is None:
        raise ValidationFailed({field: "That contact doesn't exist"})


# Organizations


def _org_derived(values: dict[str, Any]) -> dict[str, Any]:
    return {
        "name_key": fold(values["name"]),
        "search_text": search_text(
            values.get("name"), values.get("website"), values.get("industry"), values.get("notes")
        ),
    }


def create_organization(conn: Connection, **fields: Any) -> int:
    values = {k: fields.get(k) for k in ORG_FIELDS}
    now = clock.now()
    values.update(_org_derived(values), created_at=now, updated_at=now)
    return insert_one(conn, organizations.insert().values(**values))


def update_organization(conn: Connection, org_id: int, changes: dict[str, Any]) -> None:
    row = get_row(conn, organizations, org_id, "organization")
    values = {k: changes[k] for k in ORG_FIELDS if k in changes}
    merged = {**{k: row[k] for k in ORG_FIELDS}, **values}
    values.update(_org_derived(merged), updated_at=clock.now())
    conn.execute(organizations.update().where(organizations.c.id == org_id).values(**values))


# Contacts


def _contact_derived(values: dict[str, Any]) -> dict[str, Any]:
    return {
        "name_key": fold(values["name"]),
        "search_text": search_text(
            values.get("name"), values.get("email"), values.get("phone"), values.get("job_title")
        ),
    }


def create_contact(conn: Connection, **fields: Any) -> int:
    values = {k: fields.get(k) for k in CONTACT_FIELDS}
    values["status"] = values["status"] or "lead"
    require_organization(conn, values["organization_id"])
    now = clock.now()
    values.update(_contact_derived(values), created_at=now, updated_at=now)
    return insert_one(conn, contacts.insert().values(**values))


def update_contact(conn: Connection, contact_id: int, changes: dict[str, Any]) -> None:
    row = get_row(conn, contacts, contact_id, "contact")
    values = {k: changes[k] for k in CONTACT_FIELDS if k in changes}
    if "organization_id" in values:
        require_organization(conn, values["organization_id"])
    if "status" in values and values["status"] is None:
        values.pop("status")
    merged = {**{k: row[k] for k in CONTACT_FIELDS}, **values}
    values.update(_contact_derived(merged), updated_at=clock.now())
    conn.execute(contacts.update().where(contacts.c.id == contact_id).values(**values))
    if merged["status"] != row["status"]:
        add_status_change(conn, contact_id, row["status"], merged["status"])


def add_status_change(
    conn: Connection,
    contact_id: int,
    from_status: str,
    to_status: str,
    deal_id: int | None = None,
    deal_name: str | None = None,
) -> None:
    """A status-change entry on the contact's timeline, stored as data (R41)."""
    details: dict[str, Any] = {"from": from_status, "to": to_status}
    if deal_id is not None:
        details.update(deal_id=deal_id, deal_name=deal_name)
    now = clock.now()
    conn.execute(
        activities.insert().values(
            kind="status_change", details=details, contact_id=contact_id, occurred_at=now, created_at=now
        )
    )


# Activities (notes, calls and emails)


def create_activity(
    conn: Connection,
    *,
    kind: str,
    description: str,
    contact_id: int | None = None,
    deal_id: int | None = None,
    occurred_at: datetime | None = None,
    follow_up_date: date | None = None,
    follow_up_done: bool = False,
    also_on_contact: bool = True,
) -> int:
    """Logs a note, call or email.

    Logged on a deal with "Also show on the contact's timeline" ticked, it also stores
    the deal's main contact at this moment, so it stays with that person later (R21).
    """
    if kind not in USER_ACTIVITY_KINDS:
        raise ValidationFailed({"kind": "Choose note, call or email"})
    require_contact(conn, contact_id)
    if deal_id is not None:
        deal = conn.execute(select(deals.c.main_contact_id).where(deals.c.id == deal_id)).first()
        if deal is None:
            raise ValidationFailed({"deal_id": "That deal doesn't exist"})
        if contact_id is None and also_on_contact:
            contact_id = deal.main_contact_id
    if contact_id is None and deal_id is None:
        raise ValidationFailed({"contact_id": "Choose a contact or a deal"})
    now = clock.now()
    return insert_one(
        conn,
        activities.insert().values(
            kind=kind,
            description=description,
            contact_id=contact_id,
            deal_id=deal_id,
            occurred_at=clock.to_utc(occurred_at) or now,
            follow_up_date=follow_up_date,
            follow_up_done=follow_up_done,
            created_at=now,
        ),
    )


def _user_activity(conn: Connection, activity_id: int):
    row = get_row(conn, activities, activity_id, "activity")
    if row["kind"] not in USER_ACTIVITY_KINDS:
        raise ValidationFailed({"kind": "Stage and status changes can't be edited or deleted"})
    return row


def update_activity(conn: Connection, activity_id: int, changes: dict[str, Any]) -> None:
    _user_activity(conn, activity_id)
    values = {k: changes[k] for k in ACTIVITY_FIELDS if k in changes}
    if "kind" in values and values["kind"] not in USER_ACTIVITY_KINDS:
        raise ValidationFailed({"kind": "Choose note, call or email"})
    if "follow_up_done" in values and values["follow_up_done"] is None:
        # The column can't be empty: a null means "no change", as for a contact's status.
        values.pop("follow_up_done")
    if "occurred_at" in values:
        if values["occurred_at"] is None:
            values.pop("occurred_at")
        else:
            values["occurred_at"] = clock.to_utc(values["occurred_at"])
    if values:
        conn.execute(activities.update().where(activities.c.id == activity_id).values(**values))


def delete_activity(conn: Connection, activity_id: int) -> None:
    _user_activity(conn, activity_id)
    conn.execute(activities.delete().where(activities.c.id == activity_id))
