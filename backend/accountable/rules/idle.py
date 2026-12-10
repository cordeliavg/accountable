"""Idle deals and contacts, for the Copilot's list filters (R59).

A record is idle for N days when its last activity, stage and status changes included, was
more than N days before the person's today (R56). A record with no activity counts from
when it was added. A deal's activities are those whose deal_id is the deal; a contact's are
those on their timeline, whose contact_id is the contact.
"""

from datetime import date, timedelta

from sqlalchemy import Column, ColumnElement, Table, func, select

from accountable import clock
from accountable.db import activities


def last_activity_at(table: Table, link: Column) -> ColumnElement:
    """When the record's last activity happened, or when it was added if it has none."""
    latest = select(func.max(activities.c.occurred_at)).where(link == table.c.id).scalar_subquery()
    return func.coalesce(latest, table.c.created_at)


def idle_since(table: Table, link: Column, days: int, today: date) -> ColumnElement[bool]:
    """Nothing has happened since the start of the day N days before today."""
    cutoff = clock.start_of_day_utc(today - timedelta(days=days))
    return last_activity_at(table, link) < cutoff
