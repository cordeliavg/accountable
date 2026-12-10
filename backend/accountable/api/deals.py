"""Deals: list (with the stage filter), create, read with timeline, update, and move."""

from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Query, status
from sqlalchemy import case, func, select
from sqlalchemy.sql import Select

from accountable import clock
from accountable.api.common import (
    Conn,
    IdleDays,
    Order,
    Page,
    PageSize,
    is_late,
    late_condition,
    order_by,
    paged,
    ref,
    search_clause,
)
from accountable.auth.person import CurrentPerson
from accountable.db import activities, contacts, deals, organizations
from accountable.people import people_of, with_people
from accountable.records import get_row
from accountable.rules import stages
from accountable.rules.idle import idle_since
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


def _filtered(
    query: Select,
    today: date,
    open_only: bool,
    close_from: date | None,
    close_to: date | None,
    late: bool,
    idle_days: int | None,
) -> Select:
    """The Copilot's filters (R59): open only, a close date range with both ends included,
    late (R10), and idle for N days, which counts only open deals."""
    if open_only or idle_days is not None:
        query = query.where(deals.c.stage.in_(stages.OPEN_STAGES))
    if close_from is not None:
        query = query.where(deals.c.close_date >= close_from)
    if close_to is not None:
        query = query.where(deals.c.close_date <= close_to)
    if late:
        query = query.where(late_condition(deals.c.stage, deals.c.close_date, today))
    if idle_days is not None:
        query = query.where(idle_since(deals, activities.c.deal_id, idle_days, today))
    return query


def total_value_cents(conn, query: Select) -> int:
    """The value of every deal the list matches, not just the page."""
    matched = query.order_by(None).subquery()
    return conn.execute(select(func.coalesce(func.sum(matched.c.value_cents), 0))).scalar_one()


@router.get("")
def list_deals(
    conn: Conn,
    q: str | None = None,
    stage: Stage | None = None,
    open_only: Annotated[bool, Query(alias="open")] = False,
    close_from: date | None = None,
    close_to: date | None = None,
    late: bool = False,
    idle_days: IdleDays = None,
    sort: str = "name",
    order: Order = "asc",
    page: Page = 1,
    page_size: PageSize = 25,
):
    today = clock.today()
    query = deal_query()
    where = search_clause(q, [deals.c.search_text, org.c.name_key, person.c.name_key, STAGE_TEXT])
    if where is not None:
        query = query.where(where)
    if stage:
        query = query.where(deals.c.stage == stage)
    query = _filtered(query, today, open_only, close_from, close_to, late, idle_days)
    query = query.order_by(*order_by(sort, order, SORTS, deals.c.id))
    return {
        **paged(conn, query, page, page_size, lambda r: deal_item(r, today)),
        "total_value_cents": total_value_cents(conn, query),
    }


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
