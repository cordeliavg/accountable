"""The FastAPI app.

On start it creates or migrates the database, and loads the sample data when the
database is new (R2). Every error comes back as {"error": {"code", "message", "fields"}}.
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from accountable.api import mount
from accountable.config import Settings, get_settings
from accountable.db import make_engine
from accountable.errors import AppError
from accountable.migrate import upgrade
from accountable.schemas import field_errors
from accountable.seed.load import load_sample_data

log = logging.getLogger("accountable")


def error_body(code: str, message: str, fields: dict[str, str] | None = None) -> dict:
    return {"error": {"code": code, "message": message, "fields": fields or {}}}


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        path = settings.db_path
        is_new = not path.exists() or path.stat().st_size == 0
        engine = make_engine(path)
        upgrade(engine)
        if is_new:
            with engine.begin() as conn:
                load_sample_data(conn)
            log.info("Created %s with the sample data", path)
        app.state.engine = engine
        yield
        engine.dispose()

    app = FastAPI(title="Accountable", lifespan=lifespan)
    app.state.settings = settings

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    mount(app, settings.test_mode)

    @app.exception_handler(AppError)
    async def _app_error(_request: Request, exc: AppError):
        return JSONResponse(error_body(exc.code, exc.message, exc.fields), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_request: Request, exc: RequestValidationError):
        fields = field_errors(list(exc.errors()))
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


app = create_app()
