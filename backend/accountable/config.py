"""Settings read from the environment.

- ACCOUNTABLE_DB_PATH: the SQLite file (default data/accountable.db at the repo root).
- ACCOUNTABLE_API_PORT: the API's port (default 8000).
- ACCOUNTABLE_WEB_PORT: the web app's port (default 5173), named in messages.
- ACCOUNTABLE_TEST: "1" mounts the test-only endpoints.
"""

import os
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT / "data" / "accountable.db"
HOST = "127.0.0.1"


@dataclass(frozen=True)
class Settings:
    db_path: Path
    api_port: int
    test_mode: bool
    web_port: int = 5173


def get_settings() -> Settings:
    raw = os.environ.get("ACCOUNTABLE_DB_PATH")
    db_path = Path(raw) if raw else DEFAULT_DB_PATH
    if not db_path.is_absolute():
        db_path = ROOT / db_path
    return Settings(
        db_path=db_path,
        api_port=int(os.environ.get("ACCOUNTABLE_API_PORT", "8000")),
        test_mode=os.environ.get("ACCOUNTABLE_TEST") == "1",
        web_port=int(os.environ.get("ACCOUNTABLE_WEB_PORT", "5173")),
    )
