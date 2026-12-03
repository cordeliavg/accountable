"""Small read helpers for tests."""

from sqlalchemy import select

from accountable.db import activities, contacts, deals


def deal(conn, deal_id):
    return conn.execute(select(deals).where(deals.c.id == deal_id)).mappings().one()


def contact(conn, contact_id):
    return conn.execute(select(contacts).where(contacts.c.id == contact_id)).mappings().one()


def entries(conn, kind, **where):
    query = select(activities).where(activities.c.kind == kind)
    for column, value in where.items():
        query = query.where(getattr(activities.c, column) == value)
    return conn.execute(query.order_by(activities.c.id)).mappings().all()


def column_ids(conn, stage):
    rows = conn.execute(
        select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.position, deals.c.id)
    ).all()
    return [r.id for r in rows]
