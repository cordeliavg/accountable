"""The one way the Copilot reaches records: the app's own API, in the same process (R58).

Each call is an ordinary request to the app, with the person's own token and time zone, so it
goes through the same sign-in, host check, routes, rules and validation as the browser's, and
records who made a change (R49). Each is its own transaction (R3).
"""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import httpx
from starlette.types import ASGIApp

# The host check accepts it (main.LocalHostsOnly), and it never leaves the process.
BASE_URL = "http://localhost"
TIMEOUT_SECONDS = 30


@asynccontextmanager
async def api_client(app: ASGIApp, authorization: str, time_zone: str | None) -> AsyncGenerator[httpx.AsyncClient]:
    headers = {"Authorization": authorization}
    if time_zone:
        headers["X-Time-Zone"] = time_zone
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport, base_url=BASE_URL, headers=headers, timeout=TIMEOUT_SECONDS
    ) as client:
        yield client
