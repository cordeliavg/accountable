"""Whether the Copilot is ready, and what's left on the key (R64, R65).

OpenRouter's GET /key gives the key's credit (`limit`, `limit_remaining`, in dollars) and
today's free requests (`free_model_daily_requests`, for the current UTC day). The answer is
kept for 10 seconds, so opening and closing the panel doesn't ask OpenRouter each time, and
dropped after every model request, so the figures after an answer are fresh.

A problem a model request met that belongs to the key or the model (no credits, no tools, a
limit) is kept too, so the panel can say it when it opens, until a model request works.
"""

import time
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from accountable import clock
from accountable.copilot.formats import money
from accountable.copilot.openrouter import OpenRouter
from accountable.copilot.problems import OpenRouterFailed, Problem

CACHE_SECONDS = 10.0
FREE_REQUESTS_WARNING = 10
CREDIT_WARNING_SHARE = 0.10
KEPT_PROBLEMS = frozenset({"key_refused", "credits_run_out", "key_limit", "no_tools", "rate_limited"})
RATE_LIMIT_KEPT = timedelta(minutes=1)


def is_free_model(model: str) -> bool:
    return model == "openrouter/free" or model.endswith(":free")


def free_requests(model: str, key: dict[str, Any]) -> dict[str, int] | None:
    """Today's free requests, for a free model only."""
    daily = key.get("free_model_daily_requests")
    if not is_free_model(model) or not isinstance(daily, dict):
        return None
    try:
        return {"remaining": int(daily["remaining"]), "limit": int(daily["limit"])}
    except (KeyError, TypeError, ValueError):
        return None


def credit(key: dict[str, Any]) -> dict[str, int] | None:
    """The key's own credit in cents, when it has a credit limit."""
    limit, remaining = key.get("limit"), key.get("limit_remaining")
    if not isinstance(limit, int | float) or not isinstance(remaining, int | float):
        return None
    return {"remaining_cents": round(remaining * 100), "limit_cents": round(limit * 100)}


def warnings(free: dict[str, int] | None, left: dict[str, int] | None) -> list[str]:
    """R65: 10 or fewer free requests left today, or 10% or less of the key's credit."""
    found = []
    if free is not None and 0 < free["remaining"] <= FREE_REQUESTS_WARNING:
        noun = "request" if free["remaining"] == 1 else "requests"
        found.append(f"{free['remaining']} free {noun} left today. Each answer can use several.")
    if left is not None and 0 < left["remaining_cents"] <= left["limit_cents"] * CREDIT_WARNING_SHARE:
        found.append(f"{money(left['remaining_cents'])} of {money(left['limit_cents'])} credit left on this key.")
    return found


def _next_utc_midnight(now: datetime) -> datetime:
    return datetime.combine(now.date() + timedelta(days=1), datetime.min.time(), tzinfo=UTC)


def spent(free: dict[str, int] | None, left: dict[str, int] | None, now: datetime) -> Problem | None:
    """What the key's own figures already say: its credit limit used up, or no free requests
    left today, which come back at midnight UTC."""
    if left is not None and left["remaining_cents"] <= 0:
        return Problem("key_limit")
    if free is not None and free["remaining"] <= 0:
        return Problem("rate_limited", reset_at=_next_utc_midnight(now))
    return None


class CopilotStatus:
    def __init__(self, openrouter: OpenRouter, monotonic: Callable[[], float] = time.monotonic):
        self.openrouter = openrouter
        self._monotonic = monotonic
        self._cached: tuple[float, dict[str, Any] | Problem] | None = None
        self._kept: Problem | None = None
        # When a kept limit lifts, as a stored time (UTC, no tzinfo).
        self._kept_until: datetime | None = None

    def model_request_made(self, problem: Problem | None) -> None:
        """Called after each model request: the figures changed, and a key problem is kept."""
        self._cached = None
        if problem is None:
            self.forget()
        elif problem.code in KEPT_PROBLEMS:
            self._kept = problem
            self._kept_until = None
            if problem.code == "rate_limited":
                reset = problem.reset_at
                self._kept_until = (
                    reset.astimezone(UTC).replace(tzinfo=None) if reset else clock.now() + RATE_LIMIT_KEPT
                )

    def forget(self) -> None:
        """Drops what's kept, for the stand-in's state changes in test mode."""
        self._cached = None
        self._kept = None
        self._kept_until = None

    async def read(self) -> dict[str, Any]:
        """The panel's view: the model, whether a key is set, what's left, warnings and any problem."""
        answer: dict[str, Any] = {
            "model": self.openrouter.model,
            "key_set": self.openrouter.key_set,
            "free_requests": None,
            "credit": None,
            "warnings": [],
            "error": None,
        }
        if not answer["key_set"]:
            answer["error"] = Problem("not_set_up").as_json()
            return answer
        checked = await self._key_state()
        if isinstance(checked, Problem):
            answer["error"] = checked.as_json()
            return answer
        free, left = free_requests(self.openrouter.model, checked), credit(checked)
        problem = spent(free, left, clock.now().replace(tzinfo=UTC)) or self._still_kept()
        answer.update(
            free_requests=free,
            credit=left,
            warnings=warnings(free, left),
            error=problem.as_json() if problem else None,
        )
        return answer

    def _still_kept(self) -> Problem | None:
        if self._kept_until is not None and self._kept_until <= clock.now():
            self.forget()
        return self._kept

    async def _key_state(self) -> dict[str, Any] | Problem:
        now = self._monotonic()
        if self._cached is not None and now - self._cached[0] < CACHE_SECONDS:
            return self._cached[1]
        try:
            checked: dict[str, Any] | Problem = await self.openrouter.key_state()
        except OpenRouterFailed as failed:
            checked = failed.problem
        self._cached = (now, checked)
        return checked
