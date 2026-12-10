"""Settings read from the environment (R53).

`npm run dev`, `npm start` and `npm run seed` load `.env` into the environment first
(scripts/with-env.mjs), so this module reads only the environment.

- DATABASE_URL: Supabase's session pooler address, or `sqlite:///…` for a SQLite file.
- SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: the Supabase project.
- ACCOUNTABLE_API_PORT, or PORT on Render: the API's port (default 8000).
- ACCOUNTABLE_WEB_PORT: the web app's port (default 5173), named in messages.
- ACCOUNTABLE_TEST: "1" mounts the test-only endpoints and the sign-in stand-in (R55).
- RENDER_EXTERNAL_HOSTNAME: the service's onrender.com name, which the host check accepts (R54).
- OPENROUTER_API_KEY: the Copilot's OpenRouter key, optional (R64). Without it the panel says
  it isn't set up.
- OPENROUTER_MODEL: the Copilot's model, `openrouter/free` when unset (R64).

In test mode both OpenRouter settings are left out, so a real key in the environment is never
used; the Copilot talks to the stand-in for OpenRouter instead (R66).
"""

import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HOST = "127.0.0.1"
FRONTEND_DIST = ROOT / "frontend" / "dist"
REQUIRED = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")
DEFAULT_MODEL = "openrouter/free"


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
    # Kept out of repr, so the key never shows in a log line or a traceback (R64).
    openrouter_api_key: str | None = field(default=None, repr=False)
    openrouter_model: str = DEFAULT_MODEL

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


def _openrouter(env: Mapping[str, str], test_mode: bool) -> tuple[str | None, str]:
    """The Copilot's key and model, left out in test mode so only the stand-in is ever called (R66)."""
    if test_mode:
        return None, DEFAULT_MODEL
    return env.get("OPENROUTER_API_KEY", "").strip() or None, env.get("OPENROUTER_MODEL", "").strip() or DEFAULT_MODEL


def get_settings() -> Settings:
    env = os.environ
    for name in REQUIRED:
        if not env.get(name, "").strip():
            raise SettingsError(f"Accountable needs {name} in .env. See .env.example.")
    test_mode = env.get("ACCOUNTABLE_TEST") == "1"
    openrouter_api_key, openrouter_model = _openrouter(env, test_mode)
    return Settings(
        database_url=env["DATABASE_URL"].strip(),
        supabase_url=env["SUPABASE_URL"].strip().rstrip("/"),
        supabase_publishable_key=env["SUPABASE_PUBLISHABLE_KEY"].strip(),
        api_port=int(env.get("ACCOUNTABLE_API_PORT") or env.get("PORT") or "8000"),
        test_mode=test_mode,
        web_port=int(env.get("ACCOUNTABLE_WEB_PORT", "5173")),
        render_host=env.get("RENDER_EXTERNAL_HOSTNAME") or None,
        openrouter_api_key=openrouter_api_key,
        openrouter_model=openrouter_model,
    )
