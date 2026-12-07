"""Settings read from the environment (R53).

`npm run dev`, `npm start` and `npm run seed` load `.env` into the environment first
(scripts/with-env.mjs), so this module reads only the environment.

- DATABASE_URL: Supabase's session pooler address, or `sqlite:///…` for a SQLite file.
- SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: the Supabase project.
- ACCOUNTABLE_API_PORT, or PORT on Render: the API's port (default 8000).
- ACCOUNTABLE_WEB_PORT: the web app's port (default 5173), named in messages.
- ACCOUNTABLE_TEST: "1" mounts the test-only endpoints and the sign-in stand-in (R55).
- RENDER_EXTERNAL_HOSTNAME: the service's onrender.com name, which the host check accepts (R54).
"""

import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HOST = "127.0.0.1"
FRONTEND_DIST = ROOT / "frontend" / "dist"
REQUIRED = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")


class SettingsError(Exception):
    """A setting is missing or can't be used. The message says which, for the person starting the app."""


def is_sqlite(url: str) -> bool:
    return url.startswith("sqlite:")


def sqlite_path(url: str) -> Path:
    """The file a `sqlite:///…` address names. A relative path is taken from the project folder."""
    path = Path(url.split(":///", 1)[1]) if ":///" in url else Path()
    return path if path.is_absolute() else ROOT / path


@dataclass(frozen=True)
class Settings:
    database_url: str
    supabase_url: str
    supabase_publishable_key: str
    api_port: int = 8000
    test_mode: bool = False
    web_port: int = 5173
    render_host: str | None = None
    frontend_dist: Path | None = FRONTEND_DIST

    def __post_init__(self) -> None:
        # The stand-in signs anyone in, so it must never sit in front of the team's data (R55).
        if self.test_mode and not is_sqlite(self.database_url):
            raise SettingsError("Test mode (ACCOUNTABLE_TEST=1) only runs on a SQLite DATABASE_URL.")

    @property
    def is_sqlite(self) -> bool:
        return is_sqlite(self.database_url)

    @property
    def project_ref(self) -> str:
        """The first part of the project's address: `abcdefghij` in `https://abcdefghij.supabase.co`."""
        host = self.supabase_url.split("://", 1)[-1].split("/", 1)[0]
        return host.split(".", 1)[0]


def get_settings() -> Settings:
    env = os.environ
    for name in REQUIRED:
        if not env.get(name, "").strip():
            raise SettingsError(f"Accountable needs {name} in .env. See .env.example.")
    return Settings(
        database_url=env["DATABASE_URL"].strip(),
        supabase_url=env["SUPABASE_URL"].strip().rstrip("/"),
        supabase_publishable_key=env["SUPABASE_PUBLISHABLE_KEY"].strip(),
        api_port=int(env.get("ACCOUNTABLE_API_PORT") or env.get("PORT") or "8000"),
        test_mode=env.get("ACCOUNTABLE_TEST") == "1",
        web_port=int(env.get("ACCOUNTABLE_WEB_PORT", "5173")),
        render_host=env.get("RENDER_EXTERNAL_HOSTNAME") or None,
    )
