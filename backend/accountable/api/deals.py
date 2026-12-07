"""Deals: list (with the stage filter), create, read with timeline, update, and move."""

from typing import Any

from fastapi import APIRouter, status
from sqlalchemy import case, select

from accountable import clock
from accountable.api.common import Conn, Order, Page, PageSize, is_late, order_by, paged, ref, search_clause
from accountable.auth.person import CurrentPerson
from accountable.db import contacts, deals, organizations
from accountable.people import people_of, with_people
from accountable.records import get_row
from accountable.rules import stages
from accountable.rules.timeline import deal_timeline, iso_date, iso_time
from accountable.schemas import DealIn, DealPatch, MoveIn, Stage, check_required
from accountable.search import fold

router = APIRouter(prefix="/api/deals", tags=["deals"])

org = organizations.alias("o")
person = contacts.alias("p")
STAGE_ORDER = case(stages.ORDER, value=deals.c.stage)
# The stage as its folded name ("negotiation"), so the search finds the Stage column (R7).
STAGE_TEXT = case({s.key: fold(s.name) for s in stages.STAGES}, value=deals.c.stage)
SORTS = {
    "name": deals.c.name_key,
    "organization": org.c.name_key,
    "main_contact": person.c.name_key,
    "stage": STAGE_ORDER,
    "value": deals.c.value_cents,
    "probability": deals.c.probability,
    "close_date": deals.c.close_date,
    "created_at": deals.c.created_at,
}
DEAL_COLUMNS = (
    deals,
    org.c.name.label("organization_name"),
    person.c.name.label("contact_name"),
)
DEAL_JOINS = deals.outerjoin(org, org.c.id == deals.c.organization_id).outerjoin(
    person, person.c.id == deals.c.main_contact_id
)


def deal_query():
    """Deals with their organization, main contact, and who added and last changed them."""
    return with_people(select(*DEAL_COLUMNS).select_from(DEAL_JOINS), deals)


def deal_item(row: Any, today=None) -> dict[str, Any]:
    return {
        "id": row.id,
        "name": row.name,
        "organization": ref(row.organization_id, row.organization_name),
        "main_contact": ref(row.main_contact_id, row.contact_name),
        "stage": row.stage,
        "value_cents": row.value_cents,
        "probability": row.probability,
        "close_date": iso_date(row.close_date),
        "late": is_late(row.stage, row.close_date, today),
        "position": row.position,
        "created_at": iso_time(row.created_at),
        "updated_at": iso_time(row.updated_at),
        **people_of(row),
    }


@router.get("")
def list_deals(
    conn: Conn,
    q: str | None = None,
    stage: Stage | None = None,
    sort: str = "name",
    order: Order = "asc",
    page: Page = 1,
    page_size: PageSize = 25,
):
    query = deal_query()
    where = search_clause(q, [deals.c.search_text, org.c.name_key, person.c.name_key, STAGE_TEXT])
    if where is not None:
        query = query.where(where)
    if stage:
        query = query.where(deals.c.stage == stage)
    query = query.order_by(*order_by(sort, order, SORTS, deals.c.id))
    today = clock.today()
    return paged(conn, query, page, page_size, lambda r: deal_item(r, today))


def deal_detail(conn, deal_id: int) -> dict[str, Any]:
    get_row(conn, deals, deal_id, "deal")
    row = conn.execute(deal_query().where(deals.c.id == deal_id)).one()
    return {**deal_item(row), "timeline": deal_timeline(conn, deal_id)}


@router.post("", status_code=status.HTTP_201_CREATED)
def add_deal(body: DealIn, conn: Conn, person: CurrentPerson):
    check_required(body, ("name", "organization_id", "value_cents", "stage"), creating=True)
    deal_id = stages.create_deal(conn, **body.model_dump(), by=person.id)
    return deal_detail(conn, deal_id)


@router.get("/{deal_id}")
def read_deal(deal_id: int, conn: Conn):
    return deal_detail(conn, deal_id)


@router.patch("/{deal_id}")
def edit_deal(deal_id: int, body: DealPatch, conn: Conn, person: CurrentPerson):
    check_required(body, ("name", "organization_id", "value_cents", "stage"), creating=False)
    stages.update_deal(conn, deal_id, body.model_dump(exclude_unset=True), by=person.id)
    return deal_detail(conn, deal_id)


@router.post("/{deal_id}/move")
def move_deal(deal_id: int, body: MoveIn, conn: Conn, person: CurrentPerson):
    stages.move_deal(conn, deal_id, body.stage, body.before_id, body.after_id, by=person.id)
    row = conn.execute(deal_query().where(deals.c.id == deal_id)).one()
    return deal_item(row)
