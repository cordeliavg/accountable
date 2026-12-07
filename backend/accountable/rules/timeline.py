"""Timelines for contacts and deals, and recent activity (R17-R21, R24, R38).

- A contact's timeline shows every entry whose contact_id is that contact.
  "Show deal activity" off hides the entries that also belong to a deal.
- A deal's timeline shows every entry whose deal_id is that deal.
- Newest first everywhere.
- Each entry says who added it (R49).
"""

from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import and_, select
from sqlalchemy.engine import Connection
from sqlalchemy.sql import Select

from accountable.db import activities, contacts, deals
from accountable.people import people_of, with_people


def iso_time(value: datetime | None) -> str | None:
    """Stored times are UTC without tzinfo; the API sends them with the offset."""
    if value is None:
        return None
    return value.replace(tzinfo=UTC).isoformat().replace("+00:00", "Z")


def iso_date(value: date | None) -> str | None:
    return value.isoformat() if value else None


def _base_query() -> Select:
    contact = contacts.alias("c")
    deal = deals.alias("d")
    query = select(
        activities,
        contact.c.name.label("contact_name"),
        deal.c.name.label("deal_name"),
        deal.c.stage.label("deal_stage"),
    ).select_from(
        activities.outerjoin(contact, contact.c.id == activities.c.contact_id).outerjoin(
            deal, deal.c.id == activities.c.deal_id
        )
    )
    return with_people(query, activities).order_by(activities.c.occurred_at.desc(), activities.c.id.desc())


def serialize(row: Any) -> dict[str, Any]:
    return {
        "id": row.id,
        "kind": row.kind,
        "description": row.description,
        "details": row.details,
        "contact": {"id": row.contact_id, "name": row.contact_name} if row.contact_id else None,
        "deal": {"id": row.deal_id, "name": row.deal_name, "stage": row.deal_stage} if row.deal_id else None,
        "occurred_at": iso_time(row.occurred_at),
        "follow_up_date": iso_date(row.follow_up_date),
        "follow_up_done": bool(row.follow_up_done),
        "created_at": iso_time(row.created_at),
        "updated_at": iso_time(row.updated_at or row.created_at),
        **people_of(row),
    }


def contact_timeline(conn: Connection, contact_id: int, deal_activity: bool = True) -> list[dict[str, Any]]:
    query = _base_query().where(activities.c.contact_id == contact_id)
    if not deal_activity:
        query = query.where(activities.c.deal_id.is_(None))
    return [serialize(r) for r in conn.execute(query)]


def deal_timeline(conn: Connection, deal_id: int) -> list[dict[str, Any]]:
    query = _base_query().where(activities.c.deal_id == deal_id)
    return [serialize(r) for r in conn.execute(query)]


def recent_activity(conn: Connection, limit: int = 10) -> list[dict[str, Any]]:
    return [serialize(r) for r in conn.execute(_base_query().limit(limit))]


def follow_ups(conn: Connection, today: date) -> list[dict[str, Any]]:
    """Every follow-up not yet done: overdue first, then by date (R22, R38)."""
    query = (
        _base_query()
        .where(and_(activities.c.follow_up_date.is_not(None), activities.c.follow_up_done.is_(False)))
        .order_by(None)
        .order_by(activities.c.follow_up_date, activities.c.id)
    )
    items = []
    for row in conn.execute(query):
        item = serialize(row)
        item["overdue"] = row.follow_up_date < today
        items.append(item)
    # Sorted by date, overdue ones already come first; kept explicit for clarity.
    items.sort(key=lambda i: (not i["overdue"], i["follow_up_date"]))
    return items
