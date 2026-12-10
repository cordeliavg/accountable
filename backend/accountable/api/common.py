"""Shared pieces for the routers: the connection, searching, sorting and paging."""

from collections.abc import Generator, Mapping
from datetime import date
from typing import Annotated, Any

from fastapi import Depends, Query, Request
from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.engine import Connection
from sqlalchemy.sql import Select

from accountable import clock
from accountable.db import IMMEDIATE
from accountable.errors import ValidationFailed
from accountable.rules.stages import OPEN_STAGES
from accountable.search import fold

PAGE_SIZE = 25


READ_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


def get_conn(request: Request) -> Generator[Connection]:
    """One short transaction per request, committed before the response is sent.

    A request that may write takes the write lock when it starts, so two saves at once
    run one after the other instead of the second failing (R3). Reads don't wait.
    """
    with request.app.state.engine.connect() as conn:
        conn.execution_options(**{IMMEDIATE: request.method not in READ_METHODS})
        with conn.begin():
            yield conn


Conn = Annotated[Connection, Depends(get_conn, scope="function")]
Page = Annotated[int, Query(ge=1)]
PageSize = Annotated[int, Query(ge=1, le=100)]
Order = Annotated[str, Query(pattern="^(asc|desc)$")]
IdleDays = Annotated[int | None, Query(ge=1, le=3650)]


def search_clause(q: str | None, columns: list[ColumnElement]) -> ColumnElement | None:
    """Every word of the search must match one of the columns (folded text, R7)."""
    terms = fold(q).split()
    if not terms:
        return None
    parts = []
    for term in terms:
        escaped = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped}%"
        parts.append(or_(*(func.coalesce(c, "").like(pattern, escape="\\") for c in columns)))
    return and_(*parts)


def order_by(sort: str, order: str, columns: Mapping[str, ColumnElement[Any]], id_column: ColumnElement[Any]) -> list:
    if sort not in columns:
        raise ValidationFailed({"sort": f"Sort by one of: {', '.join(columns)}"})
    column = columns[sort]
    if order == "desc":
        return [column.desc(), id_column.desc()]
    return [column.asc(), id_column.asc()]


def paged(conn: Connection, query: Select, page: int, page_size: int, serialize) -> dict[str, Any]:
    total = conn.execute(select(func.count()).select_from(query.order_by(None).subquery())).scalar_one()
    rows = conn.execute(query.limit(page_size).offset((page - 1) * page_size)).all()
    return {"items": [serialize(r) for r in rows], "total": total, "page": page, "page_size": page_size}


def ref(record_id: int | None, name: str | None) -> dict[str, Any] | None:
    return {"id": record_id, "name": name} if record_id is not None else None


def is_late(stage: str, close_date: date | None, today: date | None = None) -> bool:
    """An open deal whose expected close date is before today (R10)."""
    today = today or clock.today()
    return stage in OPEN_STAGES and close_date is not None and close_date < today


def late_condition(stage: ColumnElement, close_date: ColumnElement, today: date) -> ColumnElement[bool]:
    """`is_late`'s rule as a query condition, for the deals list's `late` filter (R59)."""
    return and_(stage.in_(OPEN_STAGES), close_date.is_not(None), close_date < today)
