"""Asking the Copilot in tests, against the stand-in for OpenRouter (R66)."""

import json

from accountable.copilot.standin import KEY

MEXICO = {"X-Time-Zone": "America/Mexico_City"}
# A key that looks real, for checking it never leaks. It isn't one.
FAKE_KEY = "sk-or-v1-fake-key-for-the-tests"
__all__ = ["FAKE_KEY", "KEY", "MEXICO", "answer_of", "ask", "cards_of", "events_of", "set_state", "steps_of"]


def set_state(client, state: str, **extra) -> None:
    response = client.post("/api/test/openrouter", json={"state": state, **extra})
    assert response.status_code == 200, response.text


def events_of(response) -> list[dict]:
    assert response.status_code == 200, response.text
    return [json.loads(line) for line in response.text.splitlines() if line.strip()]


def ask(client, question: str, history: list[dict] | None = None, headers=None) -> list[dict]:
    messages = [*(history or []), {"role": "user", "content": question}]
    return events_of(client.post("/api/copilot/messages", json={"messages": messages}, headers=headers))


def answer_of(events: list[dict]) -> dict:
    found = [e for e in events if e["type"] == "answer"]
    assert len(found) == 1, events
    return found[0]


def steps_of(events: list[dict], state: str = "done") -> list[str]:
    return [e["label"] for e in events if e["type"] == "step" and e["state"] == state]


def cards_of(events: list[dict]) -> list[dict]:
    return [e["card"] for e in events if e["type"] == "card"]
