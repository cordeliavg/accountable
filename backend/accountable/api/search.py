"""The top-bar search (R52): organizations, contacts, deals and active products by name, in one request.

Each word typed must match part of the name, ignoring case and accents, on the folded
`name_key` that SQLite and Postgres both store the same way (a product's is `search_name`).
Each kind gives at most 5, sorted by name, with how many match in all.
"""

from typing import Any

from fastapi import APIRouter
from sqlalchemy import ColumnElement, Select, func, select
from sqlalchemy.engine import Connection

from accountable.api.common import Conn, ref, search_clause
from accountable.db import contacts, deals, organizations
from accountable.products.tables import products
from accountable.search import fold

router = APIRouter(prefix="/api/search", tags=["search"])
LIMIT = 5

org = organizations.alias("o")


def _found(conn: Connection, query: Select, name_key: ColumnElement, where: ColumnElement | None, serialize) -> dict:
    if where is not None:
        query = query.where(where)
    total = conn.execute(select(func.count()).select_from(query.subquery())).scalar_one()
    rows = conn.execute(query.order_by(name_key, query.selected_columns.id).limit(LIMIT)).all()
    return {"items": [serialize(r) for r in rows], "total": total}


def _organizations(conn: Connection, q: str) -> dict[str, Any]:
    query = select(organizations.c.id, organizations.c.name, organizations.c.industry)
    where = search_clause(q, [organizations.c.name_key])
    return _found(
        conn, query, organizations.c.name_key, where, lambda r: {"id": r.id, "name": r.name, "industry": r.industry}
    )


def _contacts(conn: Connection, q: str) -> dict[str, Any]:
    query = select(contacts.c.id, contacts.c.name, org.c.id.label("org_id"), org.c.name.label("org_name")).select_from(
        contacts.outerjoin(org, org.c.id == contacts.c.organization_id)
    )
    where = search_clause(q, [contacts.c.name_key])
    return _found(
        conn,
        query,
        contacts.c.name_key,
        where,
        lambda r: {"id": r.id, "name": r.name, "organization": ref(r.org_id, r.org_name)},
    )


def _deals(conn: Connection, q: str) -> dict[str, Any]:
    query = select(
        deals.c.id, deals.c.name, deals.c.stage, org.c.id.label("org_id"), org.c.name.label("org_name")
    ).select_from(deals.outerjoin(org, org.c.id == deals.c.organization_id))
    where = search_clause(q, [deals.c.name_key])
    return _found(
        conn,
        query,
        deals.c.name_key,
        where,
        lambda r: {"id": r.id, "name": r.name, "stage": r.stage, "organization": ref(r.org_id, r.org_name)},
    )


def _products(conn: Connection, q: str) -> dict[str, Any]:
    """Archived products aren't searched (R72)."""
    query = select(products.c.id, products.c.name, products.c.unit_price_cents).where(products.c.active)
    where = search_clause(q, [products.c.search_name])
    return _found(
        conn,
        query,
        products.c.search_name,
        where,
        lambda r: {"id": r.id, "name": r.name, "unit_price_cents": r.unit_price_cents},
    )


@router.get("")
def search(conn: Conn, q: str = ""):
    if not fold(q):
        empty = {"items": [], "total": 0}
        return {"organizations": empty, "contacts": empty, "deals": empty, "products": empty}
    return {
        "organizations": _organizations(conn, q),
        "contacts": _contacts(conn, q),
        "deals": _deals(conn, q),
        "products": _products(conn, q),
    }
