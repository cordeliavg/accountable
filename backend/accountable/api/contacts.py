"""Contacts: list (with the status filter), create, read with organization, deals and timeline, update."""

from typing import Any, Literal

from fastapi import APIRouter, status
from sqlalchemy import case, func, select

from accountable import clock
from accountable.api.common import (
    Conn,
    IdleDays,
    Order,
    Page,
    PageSize,
    is_late,
    order_by,
    paged,
    ref,
    search_clause,
)
from accountable.auth.person import CurrentPerson
from accountable.db import activities, contacts, deals, organizations
from accountable.people import people_for
from accountable.records import create_contact, get_row, update_contact
from accountable.rules.idle import idle_since
from accountable.rules.timeline import contact_timeline, iso_date, iso_time
from accountable.schemas import ContactIn, ContactPatch, check_required

router = APIRouter(prefix="/api/contacts", tags=["contacts"])

org = organizations.alias("o")
STATUS_ORDER = case({"lead": 0, "qualified": 1, "customer": 2}, value=contacts.c.status)
SORTS = {
    "name": contacts.c.name_key,
    "email": func.lower(contacts.c.email),
    "phone": contacts.c.phone,
    "job_title": func.lower(contacts.c.job_title),
    "organization": org.c.name_key,
    "status": STATUS_ORDER,
    "created_at": contacts.c.created_at,
}


def _list_item(row: Any) -> dict[str, Any]:
    return {
        "id": row.id,
        "name": row.name,
        "email": row.email,
        "phone": row.phone,
        "job_title": row.job_title,
        "status": row.status,
        "organization": ref(row.organization_id, row.organization_name),
        "created_at": iso_time(row.created_at),
    }


@router.get("")
def list_contacts(
    conn: Conn,
    q: str | None = None,
    status: Literal["lead", "qualified", "customer"] | None = None,
    organization_id: int | None = None,
    idle_days: IdleDays = None,
    sort: str = "name",
    order: Order = "asc",
    page: Page = 1,
    page_size: PageSize = 25,
):
    query = select(
        contacts.c.id,
        contacts.c.name,
        contacts.c.email,
        contacts.c.phone,
        contacts.c.job_title,
        contacts.c.status,
        contacts.c.organization_id,
        contacts.c.created_at,
        org.c.name.label("organization_name"),
    ).select_from(contacts.outerjoin(org, org.c.id == contacts.c.organization_id))
    # The status keys are their names in lower case ("customer"), so the search finds
    # the Status column as it reads (R7).
    where = search_clause(q, [contacts.c.search_text, org.c.name_key, contacts.c.status])
    if where is not None:
        query = query.where(where)
    if status:
        query = query.where(contacts.c.status == status)
    if organization_id is not None:
        query = query.where(contacts.c.organization_id == organization_id)
    if idle_days is not None:
        # No activity on their timeline in that time (R59).
        query = query.where(idle_since(contacts, activities.c.contact_id, idle_days, clock.today()))
    query = query.order_by(*order_by(sort, order, SORTS, contacts.c.id))
    return paged(conn, query, page, page_size, _list_item)


def contact_detail(conn, contact_id: int, deal_activity: bool = True) -> dict[str, Any]:
    row = get_row(conn, contacts, contact_id, "contact")
    org_row = (
        conn.execute(
            select(organizations.c.id, organizations.c.name).where(organizations.c.id == row["organization_id"])
        ).first()
        if row["organization_id"]
        else None
    )
    today = clock.today()
    their_deals = conn.execute(
        select(deals, org.c.name.label("organization_name"))
        .select_from(deals.outerjoin(org, org.c.id == deals.c.organization_id))
        .where(deals.c.main_contact_id == contact_id)
        .order_by(deals.c.name_key)
    ).all()
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "phone": row["phone"],
        "job_title": row["job_title"],
        "status": row["status"],
        "organization": ref(org_row.id, org_row.name) if org_row else None,
        "created_at": iso_time(row["created_at"]),
        "updated_at": iso_time(row["updated_at"]),
        **people_for(conn, row),
        "deals": [
            {
                "id": d.id,
                "name": d.name,
                "stage": d.stage,
                "value_cents": d.value_cents,
                "probability": d.probability,
                "close_date": iso_date(d.close_date),
                "late": is_late(d.stage, d.close_date, today),
                "organization": ref(d.organization_id, d.organization_name),
            }
            for d in their_deals
        ],
        "deal_activity": deal_activity,
        "timeline": contact_timeline(conn, contact_id, deal_activity),
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def add_contact(body: ContactIn, conn: Conn, person: CurrentPerson):
    check_required(body, ("name",), creating=True)
    contact_id = create_contact(conn, **body.model_dump(), by=person.id)
    return contact_detail(conn, contact_id)


@router.get("/{contact_id}")
def read_contact(contact_id: int, conn: Conn, deal_activity: bool = True):
    return contact_detail(conn, contact_id, deal_activity)


@router.patch("/{contact_id}")
def edit_contact(contact_id: int, body: ContactPatch, conn: Conn, person: CurrentPerson):
    check_required(body, ("name",), creating=False)
    update_contact(conn, contact_id, body.model_dump(exclude_unset=True), by=person.id)
    return contact_detail(conn, contact_id)
