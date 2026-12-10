"""Test-only endpoints, mounted only when ACCOUNTABLE_TEST=1 (Risk 21)."""

from fastapi import APIRouter, Request

from accountable.api.common import Conn
from accountable.copilot.standin import StateIn
from accountable.db import settings, user_settings
from accountable.products.tables import products
from accountable.seed.load import load_sample_data

router = APIRouter(prefix="/api/test", tags=["testing"])


@router.post("/reset")
def reset(conn: Conn, request: Request):
    """Puts the sample data back, and everyone's settings, so each end-to-end test file starts
    fresh. Unlike `npm run seed` (R4), it doesn't keep the settings: a test's theme or range
    must not carry into the next. The stand-in for OpenRouter goes back to "ready" too."""
    request.app.state.openrouter_standin.set("ready")
    request.app.state.copilot.status.forget()
    conn.execute(user_settings.delete())
    conn.execute(settings.delete())
    return load_sample_data(conn)


@router.post("/openrouter")
def set_openrouter(body: StateIn, request: Request):
    """Sets the stand-in for OpenRouter's key state for the next requests (R66)."""
    request.app.state.openrouter_standin.set(body.state, body.reset_ms)
    request.app.state.copilot.status.forget()
    return {"state": body.state}


@router.delete("/products", status_code=204)
def empty_products(conn: Conn) -> None:
    """Empties the price list, so the products end-to-end tests start with none, as the
    course's did. The app itself never deletes a product (R72)."""
    conn.execute(products.delete())
