"""Test-only endpoints, mounted only when ACCOUNTABLE_TEST=1 (Risk 21)."""

from fastapi import APIRouter

from accountable.api.common import Conn
from accountable.seed.load import load_sample_data

router = APIRouter(prefix="/api/test", tags=["testing"])


@router.post("/reset")
def reset(conn: Conn):
    """Puts the sample data back, so each end-to-end test file starts fresh."""
    return load_sample_data(conn)
