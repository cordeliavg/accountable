"""Mounts the routers, every one behind sign-in (R47).

/api/health is the only route open to anyone; it lives in main.py. In test mode the sign-in
stand-in is mounted too, and its tokens are the only ones accepted (R55), and so is the
stand-in for OpenRouter (R66), which needs no sign-in: the backend calls it the way it calls
OpenRouter.
"""

from collections.abc import Mapping

from fastapi import Depends, FastAPI

from accountable.api import (
    activities,
    contacts,
    copilot,
    dashboard,
    deals,
    deletes,
    follow_ups,
    organizations,
    people,
    pipeline,
    search,
    settings,
    stages,
    testing,
)
from accountable.auth.keys import JwksKeys
from accountable.auth.person import current_person
from accountable.auth.standin import StandIn
from accountable.auth.tokens import issuer_for
from accountable.config import Settings

# The books areas' code, copied from the course, reads its shared field types as `api.PathId`
# and the like (docs/specs/api.md, "Where the books code meets this app").
from accountable.fields import (
    MAX_CENTS,
    MAX_ID,
    NAME_MESSAGE,
    Cents,
    CentsSum,
    FieldError,
    Id,
    Name,
    Now,
    OptionalText,
    PageOffset,
    PathId,
    QueryId,
    Request,
    Today,
    UtcTime,
)

# After the field types above: the books areas' code reads them from this module as it loads.
from accountable.products import router as products
from accountable.products import schemas as products_schemas

ROUTERS = (
    organizations,
    contacts,
    deals,
    pipeline,
    activities,
    follow_ups,
    deletes,
    dashboard,
    settings,
    stages,
    people,
    search,
    copilot,
    products,
)


# The messages for each books area's fields, by the word its routes start with after /api,
# such as "products". The CRM and products both have a description, and only the CRM's is
# required, so a request that reached a books area's route gets that area's messages.
AREA_MESSAGES: dict[str, Mapping[str, str]] = {"products": products_schemas.FIELD_MESSAGES}


def area_messages(path: str) -> Mapping[str, str] | None:
    """The messages of the books area whose route this path reached, or None for the CRM's routes."""
    parts = path.split("/")
    return AREA_MESSAGES.get(parts[2]) if len(parts) > 2 and parts[1] == "api" else None


__all__ = [
    "MAX_CENTS",
    "MAX_ID",
    "NAME_MESSAGE",
    "Cents",
    "CentsSum",
    "FieldError",
    "Id",
    "Name",
    "Now",
    "OptionalText",
    "PageOffset",
    "PathId",
    "QueryId",
    "Request",
    "Today",
    "UtcTime",
    "area_messages",
    "mount",
]


def mount(app: FastAPI, config: Settings) -> None:
    app.state.issuer = issuer_for(config.supabase_url)
    app.state.people = {}
    signed_in = [Depends(current_person)]
    copilot.setup(app, config)
    if config.test_mode:
        standin = StandIn(app.state.issuer)
        app.state.standin = standin
        app.state.keys = standin
        app.include_router(standin.router())
        app.include_router(app.state.openrouter_standin.router())
        app.include_router(testing.router, dependencies=signed_in)
    else:
        app.state.keys = JwksKeys(config.supabase_url)
    for module in ROUTERS:
        app.include_router(module.router, dependencies=signed_in)
