"""R64, R65: what the Copilot says about its OpenRouter key, against the stand-in (R66)."""

from datetime import UTC, datetime

import httpx
import pytest
from copilot_helpers import KEY, MEXICO, ask, set_state

from accountable.copilot.openrouter import OpenRouter
from accountable.copilot.problems import MESSAGES, Problem, problem_for
from accountable.copilot.status import CopilotStatus, credit, free_requests, spent, warnings

# 6 PM UTC on the tests' today, which is noon in Mexico City.
RESET = datetime(2026, 12, 2, 18, 0, tzinfo=UTC)
RESET_MS = int(RESET.timestamp() * 1000)


def status(client, headers=None) -> dict:
    response = client.get("/api/copilot/status", headers=headers)
    assert response.status_code == 200, response.text
    assert KEY not in response.text
    return response.json()


def error_of_status(client, headers=None) -> str | None:
    error = status(client, headers)["error"]
    return error and error["message"]


def test_ready_with_the_model_and_whats_left(client):
    assert status(client) == {
        "model": "openrouter/free",
        "key_set": True,
        "free_requests": {"remaining": 47, "limit": 50},
        "credit": None,
        "warnings": [],
        "error": None,
    }


def test_no_key(client):
    set_state(client, "no_key")
    found = status(client)
    assert found["key_set"] is False
    assert found["error"] == {"code": "not_set_up", "message": MESSAGES["not_set_up"]}
    assert found["error"]["message"].startswith("The Copilot isn't set up. It needs an OpenRouter key")


@pytest.mark.parametrize(
    "state, message",
    [
        ("key_refused", "OpenRouter didn't accept the key in OPENROUTER_API_KEY. Check it on openrouter.ai."),
        ("key_limit", "This key's credit limit is used up. Raise it on openrouter.ai, or wait for it to reset."),
        ("unreachable", "Couldn't reach OpenRouter. Try again in a moment."),
    ],
)
def test_states_the_key_check_shows_at_once(client, state, message):
    set_state(client, state)
    assert error_of_status(client) == message


@pytest.mark.parametrize(
    "state, message",
    [
        ("credits_run_out", "The OpenRouter credits have run out. Add credits on openrouter.ai."),
        ("key_limit", "This key's credit limit is used up. Raise it on openrouter.ai, or wait for it to reset."),
        ("limit_reached_no_reset", "OpenRouter's request limit has been reached. Try again in a minute."),
        (
            "no_tools",
            "The model in OPENROUTER_MODEL can't use tools, so it can't run the Copilot. Choose another model.",
        ),
    ],
)
def test_states_a_question_meets_are_said_then_and_kept(client, state, message):
    set_state(client, state)
    events = ask(client, "Which deals close this month?")
    assert events[-1] == {"type": "error", "code": events[-1]["code"], "message": message}
    assert error_of_status(client) == message


def test_a_limit_with_a_reset_time_says_it_in_the_persons_zone(client):
    set_state(client, "limit_reached", reset_ms=RESET_MS)
    events = ask(client, "Which deals close this month?", headers=MEXICO)
    assert events[-1]["message"] == "OpenRouter's request limit has been reached. Try again after 12:00 PM."
    assert error_of_status(client) == "OpenRouter's request limit has been reached. Try again after 6:00 PM."


def test_a_reset_on_another_day_names_the_day():
    later = Problem("rate_limited", reset_at=datetime(2026, 12, 3, 9, 30, tzinfo=UTC))
    assert later.message().endswith("Try again after Dec 3, 9:30 AM.")


def test_a_kept_problem_goes_once_a_question_works(client):
    set_state(client, "credits_run_out")
    ask(client, "Which deals close this month?")
    client.app.state.openrouter_standin.set("ready")
    assert error_of_status(client) is not None
    ask(client, "Which deals close this month?")
    assert error_of_status(client) is None


def test_few_free_requests_and_little_credit_warn(client):
    set_state(client, "few_free_requests")
    assert status(client)["warnings"] == ["8 free requests left today. Each answer can use several."]
    set_state(client, "little_credit")
    found = status(client)
    assert found["credit"] == {"remaining_cents": 42, "limit_cents": 500}
    assert found["warnings"] == ["$0.42 of $5.00 credit left on this key."]


def test_the_free_requests_warning_starts_at_ten():
    assert warnings({"remaining": 11, "limit": 50}, None) == []
    assert warnings({"remaining": 10, "limit": 50}, None) == [
        "10 free requests left today. Each answer can use several."
    ]
    assert warnings({"remaining": 1, "limit": 50}, None) == ["1 free request left today. Each answer can use several."]


def test_the_credit_warning_starts_at_ten_percent():
    assert warnings(None, {"remaining_cents": 110, "limit_cents": 1000}) == []
    assert warnings(None, {"remaining_cents": 100, "limit_cents": 1000}) == ["$1.00 of $10.00 credit left on this key."]


def test_no_credit_without_a_key_limit_and_no_free_requests_for_a_paid_model():
    key = {"limit": None, "limit_remaining": None, "free_model_daily_requests": {"remaining": 3, "limit": 50}}
    assert credit(key) is None
    assert free_requests("anthropic/claude-haiku", key) is None
    assert free_requests("meta-llama/llama-3.3-70b-instruct:free", key) == {"remaining": 3, "limit": 50}
    assert free_requests("openrouter/free", key) == {"remaining": 3, "limit": 50}


def test_no_free_requests_left_says_when_they_come_back():
    found = free_requests("openrouter/free", {"free_model_daily_requests": {"remaining": 0, "limit": 50}})
    problem = spent(found, None, datetime(2026, 12, 2, 15, tzinfo=UTC))
    assert problem == Problem("rate_limited", reset_at=datetime(2026, 12, 3, tzinfo=UTC))


@pytest.mark.parametrize(
    "status_code, body, code",
    [
        (401, {"error": {"code": 401, "message": "No auth"}}, "key_refused"),
        (
            402,
            {"error": {"code": 402, "message": "x", "metadata": {"limit_source": "openrouter_credits"}}},
            "credits_run_out",
        ),
        (
            402,
            {"error": {"code": 402, "message": "x", "metadata": {"limit_source": "openrouter_key_limit"}}},
            "key_limit",
        ),
        (
            403,
            {"error": {"code": 403, "message": "x", "metadata": {"limit_source": "openrouter_key_limit"}}},
            "key_limit",
        ),
        (403, {"error": {"code": 403, "message": "Flagged by moderation"}}, "other"),
        (404, {"error": {"code": 404, "message": "No endpoints found that support tool use."}}, "no_tools"),
        (502, "not json at all", "other"),
    ],
)
def test_openrouters_errors(status_code, body, code):
    assert problem_for(status_code, body).code == code


def test_any_other_error_gives_openrouters_own_message():
    assert problem_for(503, {"error": {"message": "No provider available"}}).message() == (
        "OpenRouter couldn't answer: No provider available"
    )


def counting_client() -> tuple[OpenRouter, list[str]]:
    """A client whose OpenRouter only answers key checks, and counts them."""
    seen: list[str] = []

    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(request.url.path)
        return httpx.Response(200, json={"data": {"free_model_daily_requests": {"remaining": 30, "limit": 50}}})

    client = OpenRouter(
        base_url="https://openrouter.ai/api/v1",
        key=lambda: "k",
        model="openrouter/free",
        transport=httpx.MockTransport(answer),
    )
    return client, seen


@pytest.mark.anyio
async def test_the_key_check_is_kept_for_ten_seconds_and_dropped_after_a_model_request():
    now = [100.0]
    client, checks = counting_client()
    kept = CopilotStatus(client, monotonic=lambda: now[0])
    await kept.read()
    now[0] += 9.9
    await kept.read()
    assert len(checks) == 1
    now[0] += 0.2
    await kept.read()
    assert len(checks) == 2
    kept.model_request_made(None)
    assert (await kept.read())["free_requests"] == {"remaining": 30, "limit": 50}
    assert checks == ["/api/v1/key"] * 3


def test_the_real_client_sends_the_key_only_to_openrouter():
    client = OpenRouter(base_url="https://openrouter.ai/api/v1", key=lambda: "k", model="openrouter/free")
    assert client.base_url == "https://openrouter.ai/api/v1"
    assert client.timeout == 60


def test_a_kept_limit_lifts_at_its_reset_time(client, fixed_clock):
    set_state(client, "limit_reached", reset_ms=RESET_MS)
    ask(client, "Which deals close this month?")
    client.app.state.openrouter_standin.set("ready")
    assert error_of_status(client) is not None
    fixed_clock.now = datetime(2026, 12, 2, 18, 0)
    assert error_of_status(client) is None
