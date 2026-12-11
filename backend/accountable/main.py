"""The FastAPI app.

On start it migrates the database, and loads the sample data when the migrations created
the tables from nothing (R2). It serves the API under /api and, once built, the frontend
from the same server (R54). Every error comes back as {"error": {"code", "message", "fields"}}.
"""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from starlette.datastructures import Headers
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.types import ASGIApp, Receive, Scope, Send

from accountable import areas, clock, db
from accountable.api import mount, testing
from accountable.auth.person import current_person
from accountable.company import sample_data as sample_company
from accountable.config import Settings, get_settings
from accountable.db import make_engine, write_transaction
from accountable.errors import AppError, NotFound
from accountable.fields import field_messages
from accountable.migrate import upgrade
from accountable.schemas import field_errors
from accountable.seed.load import load_sample_data

log = logging.getLogger("accountable")


def error_body(code: str, message: str, fields: dict[str, str] | None = None) -> dict:
    return {"error": {"code": code, "message": message, "fields": fields or {}}}


LOCAL_HOSTS = frozenset({"127.0.0.1", "localhost"})


def host_name(header: str) -> str:
    """The name in a Host header, lower case and without its port ("[::1]:8000" gives "::1")."""
    header = header.strip().lower()
    if header.startswith("["):
        end = header.find("]")
        return header[1:end] if end > 0 else ""
    return header.split(":", 1)[0]


class LocalHostsOnly:
    """Answers only requests made to this computer's own names, or on Render to the service's
    own onrender.com name (Risk 20, R54).

    A page on another site must not reach the API by pointing its own domain at this
    computer (DNS rebinding). The browser sends the name it used in the Host header, and
    Vite's proxy passes it on unchanged.
    """

    def __init__(self, app: ASGIApp, web_port: int = 5173, render_host: str | None = None) -> None:
        self.app = app
        self.hosts = LOCAL_HOSTS | ({render_host.lower()} if render_host else set())
        self.message = f"Accountable only answers on this computer. Open it at http://localhost:{web_port}."

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] in ("http", "websocket") and host_name(Headers(scope=scope).get("host", "")) not in self.hosts:
            response = JSONResponse(
                error_body("invalid_host", self.message),
                status_code=400,
            )
            await response(scope, receive, send)
            return
        await self.app(scope, receive, send)


class RequestTimeZone:
    """Works out "today" in the time zone the browser sends in X-Time-Zone (R56)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        with clock.time_zone(Headers(scope=scope).get("x-time-zone")):
            await self.app(scope, receive, send)


class RequestEngine:
    """Gives the books areas' `db.reading()` and `db.writing()` the app's engine for the request
    (docs/specs/api.md, "Where the books code meets this app"). Sync routes run in the thread pool
    with a copy of the request's context, so they see it."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        engine = getattr(scope["app"].state, "engine", None) if scope["type"] == "http" else None
        if engine is None:
            await self.app(scope, receive, send)
            return
        token = db.current_engine.set(engine)
        try:
            await self.app(scope, receive, send)
        finally:
            db.current_engine.reset(token)


# Paths the built frontend never answers, so an unknown one gets the API's 404.
BACKEND_PREFIXES = ("api", "auth", "openrouter")


def serve_frontend(app: FastAPI, dist: Path) -> None:
    """Serves the built frontend: a file as itself, and any other path the app's index.html,
    so a page's address works when it's opened directly (R54)."""
    root = dist.resolve()
    index = root / "index.html"

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path.split("/", 1)[0] in BACKEND_PREFIXES:
            raise NotFound("Not found")
        file = (root / path).resolve()
        if path and file.is_file() and file.is_relative_to(root):
            return FileResponse(file)
        # index.html names the current build's files, so it's never kept from an older one.
        return FileResponse(index, headers={"Cache-Control": "no-cache"})


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine = make_engine(settings.database_url)
        if upgrade(engine):
            # No one's request asks for this, so the sample data counts from the computer's today.
            with write_transaction(engine) as conn, clock.zone(clock.computer_zone()):
                # Only a new database gets the made-up company, never one that existed (R79).
                # Before the sample data, whose sent quotes keep the company's details.
                sample_company.fill(conn, clock.today(), clock.now())
                load_sample_data(conn)
            log.info("Created the tables, with the sample data and a made-up company")
        app.state.engine = engine
        yield
        engine.dispose()

    app = FastAPI(title="Accountable", lifespan=lifespan)
    app.state.settings = settings
    app.add_middleware(RequestTimeZone)
    app.add_middleware(RequestEngine)
    app.add_middleware(LocalHostsOnly, web_port=settings.web_port, render_host=settings.render_host)

    @app.get("/api/health")
    def health() -> dict:
        """Open to anyone, so Render can check the service, and it says nothing else (R47)."""
        return {"ok": True}

    mount(app, settings)
    areas.mount(app)
    if settings.test_mode:
        # After accountable.api is whole: the reset loads the books areas' sample data (areas.py).
        app.include_router(testing.router, dependencies=[Depends(current_person)])
    if settings.frontend_dist is not None and (settings.frontend_dist / "index.html").is_file():
        serve_frontend(app, settings.frontend_dist)

    @app.exception_handler(AppError)
    async def _app_error(_request: Request, exc: AppError):
        return JSONResponse(error_body(exc.code, exc.message, exc.fields), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(request: Request, exc: RequestValidationError):
        messages = areas.area_messages(request.url.path)
        errors = list(exc.errors())
        fields = field_errors(errors) if messages is None else field_messages(errors, messages)
        message = next(iter(fields.values()), "Check the highlighted fields")
        return JSONResponse(error_body("validation_error", message, fields), status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_request: Request, exc: StarletteHTTPException):
        code = "not_found" if exc.status_code == 404 else "http_error"
        message = "Not found" if exc.status_code == 404 else str(exc.detail)
        return JSONResponse(error_body(code, message), status_code=exc.status_code)

    @app.exception_handler(Exception)
    async def _server_error(_request: Request, exc: Exception):
        log.exception("Unexpected error", exc_info=exc)
        return JSONResponse(
            error_body("server_error", "Something went wrong on the server, so nothing was saved. Try again."),
            status_code=500,
        )

    return app
