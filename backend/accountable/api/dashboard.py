"""Every dashboard figure in one call (R36-R39)."""

from typing import Literal

from fastapi import APIRouter

from accountable import clock
from accountable.api.common import Conn
from accountable.api.settings import dashboard_range
from accountable.auth.person import CurrentPerson
from accountable.rules.dashboard import dashboard

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("")
def read_dashboard(conn: Conn, person: CurrentPerson, range: Literal["3m", "6m", "12m", "ytd"] | None = None):
    """Without `range`, it uses the person's remembered one (R51)."""
    return dashboard(conn, range or dashboard_range(conn, person.id), clock.today())
