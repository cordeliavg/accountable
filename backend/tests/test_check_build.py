"""R54: `npm start` serves the built frontend, so it first checks that the build exists and
isn't older than the frontend's code (scripts/check-build.mjs)."""

import os
import subprocess
from pathlib import Path

import pytest

from accountable.config import ROOT

SCRIPT = ROOT / "scripts" / "check-build.mjs"
OLD, NEW = 1_700_000_000, 1_800_000_000


def check(frontend: Path) -> subprocess.CompletedProcess:
    return subprocess.run(["node", str(SCRIPT), str(frontend)], check=False, capture_output=True, text=True, timeout=10)


def touch(path: Path, when: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("x")
    os.utime(path, (when, when))


@pytest.fixture
def frontend(tmp_path):
    folder = tmp_path / "frontend"
    touch(folder / "index.html", OLD)
    touch(folder / "vite.config.ts", OLD)
    touch(folder / "src" / "components" / "Card.tsx", OLD)
    return folder


def test_a_missing_build_stops_the_start_and_says_what_to_run(frontend):
    result = check(frontend)
    assert result.returncode == 1
    assert "The frontend isn't built. Run npm run build first." in result.stderr


def test_a_build_older_than_the_code_starts_with_a_warning(frontend):
    touch(frontend / "dist" / "index.html", OLD + 10)
    touch(frontend / "src" / "components" / "Card.tsx", NEW)
    result = check(frontend)
    assert result.returncode == 0
    assert "The built frontend is older than its code. Run npm run build to see your latest changes." in result.stderr


def test_a_current_build_starts_quietly(frontend):
    touch(frontend / "dist" / "index.html", NEW)
    result = check(frontend)
    assert (result.returncode, result.stderr) == (0, "")
