"""What the panel says when the model can't answer (R58, R61, R64), from OpenRouter's answers.

OpenRouter's errors are {"error": {"code", "message", "metadata"}}. A spent key limit comes
as a 402 or a 403 (its docs say both), so `metadata.limit_source` decides. A 429 gives its
reset time in X-RateLimit-Reset, in milliseconds since 1970. An error can also come inside
a 200 answer, at the top level or on the first choice.
"""

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from accountable import clock

MESSAGES = {
    "not_set_up": (
        "The Copilot isn't set up. It needs an OpenRouter key, OPENROUTER_API_KEY, in .env, "
        "or in the service's Environment on Render."
    ),
    "key_refused": "OpenRouter didn't accept the key in OPENROUTER_API_KEY. Check it on openrouter.ai.",
    "credits_run_out": "The OpenRouter credits have run out. Add credits on openrouter.ai.",
    "key_limit": "This key's credit limit is used up. Raise it on openrouter.ai, or wait for it to reset.",
    "no_tools": ("The model in OPENROUTER_MODEL can't use tools, so it can't run the Copilot. Choose another model."),
    "unreachable": "Couldn't reach OpenRouter. Try again in a moment.",
    "timed_out": "The model took too long to answer. Try again.",
    "too_many_steps": "That took too many steps. Try a narrower question.",
    "too_many_changes": (
        "That's more changes than I can make at once. Do them in the app, or ask for a few at a time."
    ),
}
LIMIT_REACHED = "OpenRouter's request limit has been reached."


@dataclass(frozen=True)
class Problem:
    """Why there's no answer. `code` names it; `detail` is OpenRouter's own message for any
    other error, and `reset_at` when a limit lifts."""

    code: str
    detail: str | None = None
    reset_at: datetime | None = None

    def message(self) -> str:
        """In plain words, with a reset time in the person's own time zone (R56)."""
        if self.code == "rate_limited":
            return f"{LIMIT_REACHED} {self._try_again()}"
        if self.code == "other":
            return f"OpenRouter couldn't answer: {self.detail or 'no reason given'}"
        return MESSAGES[self.code]

    def as_json(self) -> dict[str, str]:
        return {"code": self.code, "message": self.message()}

    def _try_again(self) -> str:
        if self.reset_at is None:
            return "Try again in a minute."
        local = self.reset_at.astimezone(clock.current_zone())
        time = f"{local:%I:%M %p}".lstrip("0")
        if local.date() != clock.today():
            time = f"{local:%b} {local.day}, {time}"
        return f"Try again after {time}."


class OpenRouterFailed(Exception):
    def __init__(self, problem: Problem):
        super().__init__(problem.code)
        self.problem = problem


def _error_of(body: Any) -> dict[str, Any]:
    error = body.get("error") if isinstance(body, dict) else None
    return error if isinstance(error, dict) else {}


def _reset_at(headers: Any) -> datetime | None:
    raw = headers.get("x-ratelimit-reset") if headers else None
    if raw is None:
        return None
    try:
        milliseconds = int(float(raw))
    except (TypeError, ValueError):
        return None
    return datetime.fromtimestamp(milliseconds / 1000, UTC)


def _limit_source(error: dict[str, Any]) -> str | None:
    metadata = error.get("metadata")
    return metadata.get("limit_source") if isinstance(metadata, dict) else None


def problem_for(status: int, body: Any, headers: Any = None) -> Problem:
    """The problem an error answer from OpenRouter describes."""
    error = _error_of(body)
    message = str(error.get("message") or f"HTTP {status}")
    if status == 401:
        return Problem("key_refused")
    if status in (402, 403) and _limit_source(error) == "openrouter_key_limit":
        return Problem("key_limit")
    if status == 402:
        return Problem("credits_run_out")
    if status == 429:
        return Problem("rate_limited", reset_at=_reset_at(headers))
    if status == 404 and "tool" in message.lower():
        return Problem("no_tools")
    return Problem("other", detail=message)


def error_in_answer(body: dict[str, Any]) -> Problem | None:
    """An error OpenRouter sent inside a 200 answer, at the top level or on the first choice."""
    error = body.get("error")
    choices = body.get("choices")
    if not error and isinstance(choices, list) and choices and isinstance(choices[0], dict):
        error = choices[0].get("error")
    if not isinstance(error, dict):
        return None
    code = error.get("code")
    status = code if isinstance(code, int) else 500
    return problem_for(status, {"error": error})
