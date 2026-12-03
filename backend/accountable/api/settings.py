"""App settings. For now, the dashboard range (R36)."""

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.engine import Connection

from accountable.api.common import Conn
from accountable.db import settings as settings_table
from accountable.rules.dashboard import DEFAULT_RANGE, RANGES
from accountable.schemas import SettingsIn

router = APIRouter(prefix="/api/settings", tags=["settings"])


def dashboard_range(conn: Connection) -> str:
    row = conn.execute(select(settings_table.c.value).where(settings_table.c.key == "dashboard_range")).first()
    return row.value if row and row.value in RANGES else DEFAULT_RANGE


@router.get("")
def read_settings(conn: Conn):
    return {"dashboard_range": dashboard_range(conn)}


@router.put("")
def save_settings(body: SettingsIn, conn: Conn):
    conn.execute(settings_table.delete().where(settings_table.c.key == "dashboard_range"))
    conn.execute(settings_table.insert().values(key="dashboard_range", value=body.dashboard_range))
    return {"dashboard_range": body.dashboard_range}
