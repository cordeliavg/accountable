"""App settings: the dashboard range (R36) and the color mode (R45)."""

from typing import get_args

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.engine import Connection

from accountable.api.common import Conn
from accountable.db import settings as settings_table
from accountable.rules.dashboard import DEFAULT_RANGE, RANGES
from accountable.schemas import ColorMode, SettingsIn

router = APIRouter(prefix="/api/settings", tags=["settings"])

# Each setting's allowed values and its value when unset or unknown.
ALLOWED: dict[str, tuple[str, ...]] = {"dashboard_range": RANGES, "color_mode": get_args(ColorMode)}
DEFAULTS = {"dashboard_range": DEFAULT_RANGE, "color_mode": "light"}


def read_setting(conn: Connection, key: str) -> str:
    row = conn.execute(select(settings_table.c.value).where(settings_table.c.key == key)).first()
    return row.value if row and row.value in ALLOWED[key] else DEFAULTS[key]


def dashboard_range(conn: Connection) -> str:
    return read_setting(conn, "dashboard_range")


def all_settings(conn: Connection) -> dict[str, str]:
    return {key: read_setting(conn, key) for key in DEFAULTS}


@router.get("")
def read_settings(conn: Conn):
    return all_settings(conn)


@router.put("")
def save_settings(body: SettingsIn, conn: Conn):
    for key, value in body.model_dump(exclude_none=True).items():
        conn.execute(settings_table.delete().where(settings_table.c.key == key))
        conn.execute(settings_table.insert().values(key=key, value=value))
    return all_settings(conn)
