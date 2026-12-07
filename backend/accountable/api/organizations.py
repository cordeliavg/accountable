"""Organizations: list, create, read with contacts and deals, update."""

from typing import Any

from fastapi import APIRouter, status
from sqlalchemy import func, select

from accountable import clock
from accountable.api.common import Conn, Order, Page, PageSize, is_late, order_by, paged, ref, search_clause
from accountable.auth.person import CurrentPerson
from accountable.db import contacts, deals, organizations
from accountable.people import people_for
from accountable.records import create_organization, get_row, update_organization
from accountable.rules.stages import OPEN_STAGES
from accountable.rules.timeline import iso_date, iso_time
from accountable.schemas import OrganizationIn, OrganizationPatch, check_required

router = APIRouter(prefix="/api/organizations", tags=["organizations"])

contacts_count = (
    select(func.count())
    .where(contacts.c.organization_id == organizations.c.id)
    .correlate(organizations)
    .scalar_subquery()
)
open_deals_value = (
    select(func.coalesce(func.sum(deals.c.value_cents), 0))
    .where(deals.c.organization_id == organizations.c.id, deals.c.stage.in_(OPEN_STAGES))
    .correlate(organizations)
    .scalar_subquery()
)
deals_count = (
    select(func.count()).where(deals.c.organization_id == organizations.c.id).correlate(organizations).scalar_subquery()
)

SORTS = {
    "name": organizations.c.name_key,
    "industry": func.lower(organizations.c.industry),
    "website": func.lower(organizations.c.website),
    "contacts": contacts_count,
    "deals": deals_count,
    "open_value": open_deals_value,
    "created_at": organizations.c.created_at,
}


def _list_item(row: Any) -> dict[str, Any]:
    return {
        "id": row.id,
        "name": row.name,
        "website": row.website,
        "industry": row.industry,
        "contacts_count": row.contacts_count,
        "deals_count": row.deals_count,
        "open_value_cents": row.open_value_cents,
        "created_at": iso_time(row.created_at),
    }


@router.get("")
def list_organizations(
    conn: Conn, q: str | None = None, sort: str = "name", order: Order = "asc", page: Page = 1, page_size: PageSize = 25
):
    query = select(
        organizations.c.id,
        organizations.c.name,
        organizations.c.website,
        organizations.c.industry,
        organizations.c.created_at,
        contacts_count.label("contacts_count"),
        deals_count.label("deals_count"),
        open_deals_value.label("open_value_cents"),
    )
    where = search_clause(q, [organizations.c.search_text])
    if where is not None:
        query = query.where(where)
    query = query.order_by(*order_by(sort, order, SORTS, organizations.c.id))
    return paged(conn, query, page, page_size, _list_item)


def organization_detail(conn, org_id: int) -> dict[str, Any]:
    org = get_row(conn, organizations, org_id, "organization")
    today = clock.today()
    people = conn.execute(
        select(contacts.c.id, contacts.c.name, contacts.c.email, contacts.c.job_title, contacts.c.status)
        .where(contacts.c.organization_id == org_id)
        .order_by(contacts.c.name_key)
    ).all()
    contact_alias = contacts.alias("mc")
    org_deals = conn.execute(
        select(deals, contact_alias.c.name.label("contact_name"))
        .select_from(deals.outerjoin(contact_alias, contact_alias.c.id == deals.c.main_contact_id))
        .where(deals.c.organization_id == org_id)
        .order_by(deals.c.name_key)
    ).all()
    return {
        "id": org["id"],
        "name": org["name"],
        "website": org["website"],
        "industry": org["industry"],
        "notes": org["notes"],
        "created_at": iso_time(org["created_at"]),
        "updated_at": iso_time(org["updated_at"]),
        **people_for(conn, org),
        "contacts": [
            {"id": p.id, "name": p.name, "email": p.email, "job_title": p.job_title, "status": p.status} for p in people
        ],
        "deals": [
            {
                "id": d.id,
                "name": d.name,
                "stage": d.stage,
                "value_cents": d.value_cents,
                "probability": d.probability,
                "close_date": iso_date(d.close_date),
                "late": is_late(d.stage, d.close_date, today),
                "main_contact": ref(d.main_contact_id, d.contact_name),
            }
            for d in org_deals
        ],
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def add_organization(body: OrganizationIn, conn: Conn, person: CurrentPerson):
    check_required(body, ("name",), creating=True)
    org_id = create_organization(conn, **body.model_dump(exclude={"id"}), by=person.id)
    return organization_detail(conn, org_id)


@router.get("/{org_id}")
def read_organization(org_id: int, conn: Conn):
    return organization_detail(conn, org_id)


@router.patch("/{org_id}")
def edit_organization(org_id: int, body: OrganizationPatch, conn: Conn, person: CurrentPerson):
    check_required(body, ("name",), creating=False)
    update_organization(conn, org_id, body.model_dump(exclude_unset=True), by=person.id)
    return organization_detail(conn, org_id)
