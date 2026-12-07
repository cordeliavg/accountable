"""Mounts the routers, every one behind sign-in (R47).

/api/health is the only route open to anyone; it lives in main.py. In test mode the sign-in
stand-in is mounted too, and its tokens are the only ones accepted (R55).
"""

from fastapi import Depends, FastAPI

from accountable.api import (
    activities,
    contacts,
    dashboard,
    deals,
    deletes,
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

ROUTERS = (organizations, contacts, deals, pipeline, activities, deletes, dashboard, settings, stages, people, search)


def mount(app: FastAPI, config: Settings) -> None:
    app.state.issuer = issuer_for(config.supabase_url)
    app.state.people = {}
    signed_in = [Depends(current_person)]
    if config.test_mode:
        standin = StandIn(app.state.issuer)
        app.state.standin = standin
        app.state.keys = standin
        app.include_router(standin.router())
        app.include_router(testing.router, dependencies=signed_in)
    else:
        app.state.keys = JwksKeys(config.supabase_url)
    for module in ROUTERS:
        app.include_router(module.router, dependencies=signed_in)
