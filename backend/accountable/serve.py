"""Starts the API: for `npm run dev` and `npm start`, and on Render (R1, R54).

It listens on this computer only (127.0.0.1), and on every address only on Render, where
RENDER is set, since Render reaches the service from outside it.
"""

import os
import sys

import uvicorn

from accountable.config import HOST, SettingsError, get_settings


def listen_host() -> str:
    return "0.0.0.0" if os.environ.get("RENDER") else HOST


def main() -> int:
    try:
        settings = get_settings()
    except SettingsError as error:
        print(error, file=sys.stderr)
        return 1
    if settings.test_mode:
        from accountable.auth.standin import describe_people

        print(describe_people(), flush=True)
    log_level = os.environ.get("ACCOUNTABLE_LOG_LEVEL", "info")
    uvicorn.run(
        "accountable.main:create_app",
        factory=True,
        host=listen_host(),
        port=settings.api_port,
        log_level=log_level,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
