"""The follow-ups not yet done, as a list the Copilot can page and filter (R59).

The same rule as the dashboard's follow-ups (R22, R38), in rules/timeline.py.
"""

from datetime import date

from fastapi import APIRouter

from accountable import clock
from accountable.api.common import Conn, Page, PageSize, paged
from accountable.rules.timeline import follow_up_item, follow_up_query

router = APIRouter(prefix="/api/follow-ups", tags=["follow-ups"])


@router.get("")
def list_follow_ups(
    conn: Conn,
    overdue: bool = False,
    due_from: date | None = None,
    due_to: date | None = None,
    page: Page = 1,
    page_size: PageSize = 25,
):
    today = clock.today()
    query = follow_up_query(today, overdue, due_from, due_to)
    return paged(conn, query, page, page_size, lambda row: follow_up_item(row, today))
