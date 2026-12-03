"""Mounts the routers."""

from fastapi import FastAPI

from accountable.api import (
    activities,
    contacts,
    dashboard,
    deals,
    deletes,
    organizations,
    pipeline,
    settings,
    stages,
    testing,
)


def mount(app: FastAPI, test_mode: bool) -> None:
    for module in (organizations, contacts, deals, pipeline, activities, deletes, dashboard, settings, stages):
        app.include_router(module.router)
    if test_mode:
        app.include_router(testing.router)
