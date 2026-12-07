"""Each person's own settings (R51): the dashboard range (R36) and the theme (R45).

They're saved under the signed-in person, so they follow them to any browser, and one
person's choice never changes another's. Someone who hasn't chosen has Last 6 months and
System. The shared `settings` table from before is no longer read or written.
"""

from typing import get_args

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.engine import Connection

from accountable.api.common import Conn
from accountable.auth.person import CurrentPerson
from accountable.db import user_settings
from accountable.rules.dashboard import DEFAULT_RANGE, RANGES
from accountable.schemas import SettingsIn, Theme

router = APIRouter(prefix="/api/settings", tags=["settings"])

# Each setting's allowed values and its value when unset or unknown.
ALLOWED: dict[str, tuple[str, ...]] = {"dashboard_range": RANGES, "theme": get_args(Theme)}
DEFAULTS = {"dashboard_range": DEFAULT_RANGE, "theme": "system"}


def read_setting(conn: Connection, person_id: str, key: str) -> str:
    row = conn.execute(
        select(user_settings.c.value).where(user_settings.c.user_id == person_id, user_settings.c.key == key)
    ).first()
    return row.value if row and row.value in ALLOWED[key] else DEFAULTS[key]


def dashboard_range(conn: Connection, person_id: str) -> str:
    return read_setting(conn, person_id, "dashboard_range")


def settings_of(conn: Connection, person_id: str) -> dict[str, str]:
    return {key: read_setting(conn, person_id, key) for key in DEFAULTS}


@router.get("")
def read_settings(conn: Conn, person: CurrentPerson):
    return settings_of(conn, person.id)


@router.put("")
def save_settings(body: SettingsIn, conn: Conn, person: CurrentPerson):
    for key, value in body.model_dump(exclude_none=True).items():
        mine = (user_settings.c.user_id == person.id) & (user_settings.c.key == key)
        conn.execute(user_settings.delete().where(mine))
        conn.execute(user_settings.insert().values(user_id=person.id, key=key, value=value))
    return settings_of(conn, person.id)
