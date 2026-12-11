"""Test-only endpoints, mounted only when ACCOUNTABLE_TEST=1 (Risk 21).

main.py mounts them, after `accountable.api` is whole: the reset loads the books areas' sample
data, whose code reads `accountable.api`'s field types as it loads (areas.py).
"""

from fastapi import APIRouter, Request

from accountable import clock
from accountable.api.common import Conn
from accountable.company import sample_data as sample_company
from accountable.company.tables import number_counters
from accountable.copilot.standin import StateIn
from accountable.db import settings, user_settings
from accountable.products.tables import products
from accountable.quotes.tables import quote_lines, quotes
from accountable.seed.load import load_sample_data

router = APIRouter(prefix="/api/test", tags=["testing"])


@router.post("/reset")
def reset(conn: Conn, request: Request):
    """Puts the sample data back, and everyone's settings and the made-up company's, so each
    end-to-end test file starts fresh. Unlike `npm run seed` (R4), it doesn't keep the settings:
    a test's theme or range, or its company name, must not carry into the next (R79). The
    stand-in for OpenRouter goes back to "ready" too."""
    request.app.state.openrouter_standin.set("ready")
    request.app.state.copilot.status.forget()
    conn.execute(user_settings.delete())
    conn.execute(settings.delete())
    # Before the sample data, whose sent quotes keep the company's details.
    sample_company.fill(conn, clock.now())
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
    course's did. The sample quotes' lines hold their products, so they go first, with the
    count of quote numbers. The app itself never deletes a product or a quote (R72, R97)."""
    for table in (quote_lines, quotes, number_counters, products):
        conn.execute(table.delete())
