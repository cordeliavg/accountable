"""Test-only endpoints, mounted only when ACCOUNTABLE_TEST=1 (Risk 21)."""

from fastapi import APIRouter

from accountable.api.common import Conn
from accountable.db import settings, user_settings
from accountable.seed.load import load_sample_data

router = APIRouter(prefix="/api/test", tags=["testing"])


@router.post("/reset")
def reset(conn: Conn):
    """Puts the sample data back, and everyone's settings, so each end-to-end test file starts
    fresh. Unlike `npm run seed` (R4), it doesn't keep the settings: a test's theme or range
    must not carry into the next."""
    conn.execute(user_settings.delete())
    conn.execute(settings.delete())
    return load_sample_data(conn)
