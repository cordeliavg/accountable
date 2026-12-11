"""The books areas, copied from the course: their routers, their field messages, what each
holds, and where their documents keep their numbers (docs/specs/api.md, "Where the books code
meets this app").

Kept apart from `accountable.api`: the books code reads `api.PathId` and the like as it loads,
so `accountable.api` has to be whole before any of it is imported. Importing it from here,
after `accountable.api`, keeps that true whatever order the imports are sorted in.
"""

from collections.abc import Mapping

from fastapi import Depends, FastAPI

from accountable.auth.person import current_person
from accountable.company import router as company
from accountable.company import schemas as company_schemas
from accountable.company.documents import Numbered
from accountable.holds import Hold
from accountable.products import router as products
from accountable.products import schemas as products_schemas
from accountable.quotes import router as quotes
from accountable.quotes import schemas as quotes_schemas
from accountable.quotes import tables as quotes_tables

ROUTERS = (products, company, quotes)

# The messages for each books area's fields, by the word its routes start with after /api,
# such as "products". The CRM and products both have a description, and only the CRM's is
# required, so a request that reached a books area's route gets that area's messages.
AREA_MESSAGES: dict[str, Mapping[str, str]] = {
    "products": products_schemas.FIELD_MESSAGES,
    "company": company_schemas.FIELD_MESSAGES,
    "quotes": quotes_schemas.FIELD_MESSAGES,
}

# Where each area keeps the numbers its documents take, so the company settings can check a
# new prefix against them without naming the areas (B6, here R77).
NUMBERED: tuple[Numbered, ...] = quotes_tables.NUMBERED

# What holds a record of another area, so no delete leaves it pointing at nothing (R97).
HOLDS: tuple[Hold, ...] = quotes_tables.HOLDS


def area_messages(path: str) -> Mapping[str, str] | None:
    """The messages of the books area whose route this path reached, or None for the CRM's routes."""
    parts = path.split("/")
    return AREA_MESSAGES.get(parts[2]) if len(parts) > 2 and parts[1] == "api" else None


def mount(app: FastAPI) -> None:
    """Every books route behind sign-in (R47), and what the areas share on the app."""
    app.state.numbered = list(NUMBERED)
    app.state.holds = list(HOLDS)
    for module in ROUTERS:
        app.include_router(module.router, dependencies=[Depends(current_person)])
