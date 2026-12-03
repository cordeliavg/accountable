"""Starts the API for `npm run dev`, on this computer only (127.0.0.1)."""

import os

import uvicorn

from accountable.config import HOST, get_settings


def main() -> None:
    settings = get_settings()
    log_level = os.environ.get("ACCOUNTABLE_LOG_LEVEL", "info")
    uvicorn.run("accountable.main:app", host=HOST, port=settings.api_port, log_level=log_level)


if __name__ == "__main__":
    main()
