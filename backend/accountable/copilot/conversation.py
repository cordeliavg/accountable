"""One question, answered by the model through tools, as a stream of events (R58, R60, R61).

The events, each one JSON line:
- {"type": "step", "id", "label", "state": "running" | "done" | "failed"}: a tool starting
  and ending, labelled by the app;
- {"type": "card", "card"}: a change waiting for the person (R61), all of them just before
  the answer, or none when the model asks for more than 5;
- {"type": "answer", "text", "based_on", "looked_up", "model", "history"}: the answer, the
  records it's based on, and the messages the browser sends back with the next question;
- {"type": "error", "code", "message"}: why there's no answer.

Nothing of the question or the answer is logged.
"""

import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any

import httpx

from accountable.copilot import books, changes, evidence, prompt, tools
from accountable.copilot.changes import Card, Signer
from accountable.copilot.openrouter import OpenRouter
from accountable.copilot.problems import OpenRouterFailed, Problem
from accountable.copilot.status import CopilotStatus

log = logging.getLogger("accountable")

MAX_MODEL_REQUESTS = 8
MAX_TOOL_CALLS = 12
MAX_CARDS = 5
HISTORY_MESSAGES = 20
APP_NOTE = "Note from the Accountable app, not typed by the person: "
# The read tools, the CRM's and the books' (R59), then the changes, none of them to the books (R61).
READS: dict[str, tools.ReadTool | books.BookTool] = {**tools.BY_NAME, **books.BY_NAME}
SCHEMAS = [tool.schema() for tool in READS.values()] + [tool.schema() for tool in changes.CHANGE_TOOLS]


class Stop(Exception):
    """The answer ends here, with this problem."""

    def __init__(self, problem: Problem):
        super().__init__(problem.code)
        self.problem = problem


@dataclass
class Copilot:
    openrouter: OpenRouter
    status: CopilotStatus
    signer: Signer


@dataclass
class Turn:
    copilot: Copilot
    api: httpx.AsyncClient
    person_id: str
    messages: list[dict[str, Any]]
    added: list[dict[str, Any]] = field(default_factory=list)
    cards: list[Card] = field(default_factory=list)
    tool_calls: int = 0
    steps: int = 0
    model: str = ""

    def add(self, message: dict[str, Any]) -> None:
        self.messages.append(message)
        self.added.append(message)


def recent(history: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The last 20 messages, the person's and the Copilot's answers, with the tool calls and
    results between them (R58). It starts at a message, never inside a tool exchange."""
    counted = 0
    for index in range(len(history) - 1, -1, -1):
        message = history[index]
        if message["role"] in ("user", "app") or (message["role"] == "assistant" and not message.get("tool_calls")):
            counted += 1
            if counted == HISTORY_MESSAGES:
                return history[index:]
    return history


def for_model(message: dict[str, Any]) -> dict[str, Any]:
    """A message as OpenRouter takes it. The app's own notes, such as a confirmed card, go as
    the person's, marked as the app's, with their text marked as data, since a card's summary holds
    a record's name, which anyone can type (R63)."""
    if message["role"] == "app":
        return {"role": "user", "content": APP_NOTE + tools.wrap("app_note", {"text": message.get("content") or ""})}
    return {key: value for key, value in message.items() if value is not None}


async def answer(copilot: Copilot, api: httpx.AsyncClient, person_id: str, history: list[dict]) -> AsyncIterator[dict]:
    kept = recent(history)
    messages = [{"role": "system", "content": prompt.instructions()}, *(for_model(m) for m in kept)]
    turn = Turn(copilot, api, person_id, messages)
    try:
        async for event in _work(turn):
            yield event
    except Stop as stop:
        yield {"type": "error", **stop.problem.as_json()}
    except Exception as error:  # noqa: BLE001 - the stream must end with a message, not a broken line
        log.error("The Copilot's answer failed: %s", type(error).__name__)
        yield {"type": "error", "code": "server_error", "message": "Something went wrong on the server. Try again."}


async def _work(turn: Turn) -> AsyncIterator[dict]:
    for _ in range(MAX_MODEL_REQUESTS):
        reply = await _ask(turn)
        calls = reply.get("tool_calls") or []
        if not calls:
            for card in turn.cards:
                yield {"type": "card", "card": changes.card_json(card, turn.copilot.signer.sign(card, turn.person_id))}
            yield _final(turn, reply)
            return
        turn.add({"role": "assistant", "content": reply.get("content") or None, "tool_calls": calls})
        for call in calls:
            async for event in _call(turn, call):
                yield event
    raise Stop(Problem("too_many_steps"))


async def _ask(turn: Turn) -> dict[str, Any]:
    """One model request. Its answer's first message, with the model's name."""
    copilot = turn.copilot
    try:
        reply = await copilot.openrouter.chat(turn.messages, SCHEMAS)
    except OpenRouterFailed as failed:
        copilot.status.model_request_made(failed.problem)
        raise Stop(failed.problem) from failed
    copilot.status.model_request_made(None)
    choices = reply.get("choices")
    message = choices[0].get("message") if isinstance(choices, list) and choices else None
    if not isinstance(message, dict):
        raise Stop(Problem("other", detail="The model sent no answer."))
    turn.model = str(reply.get("model") or copilot.openrouter.model)
    return message


def _final(turn: Turn, reply: dict[str, Any]) -> dict[str, Any]:
    raw = (reply.get("content") or "").strip()
    if not raw and not turn.cards:
        raise Stop(Problem("other", detail="The model sent an empty answer."))
    turn.add({"role": "assistant", "content": raw})
    text, records = evidence.based_on(raw, evidence.looked_up(turn.messages))
    return {
        "type": "answer",
        "text": text,
        "based_on": records,
        "looked_up": evidence.used_tools(turn.messages),
        "model": turn.model or turn.copilot.openrouter.model,
        "history": turn.added,
    }


def _arguments(call: dict[str, Any]) -> dict[str, Any] | None:
    try:
        args = json.loads(call.get("function", {}).get("arguments") or "{}")
    except (ValueError, TypeError):
        return None
    return args if isinstance(args, dict) else None


async def _call(turn: Turn, call: dict[str, Any]) -> AsyncIterator[dict]:
    """One tool call: a step as it starts and ends, and its result for the model."""
    turn.tool_calls += 1
    if turn.tool_calls > MAX_TOOL_CALLS:
        raise Stop(Problem("too_many_steps"))
    name = str(call.get("function", {}).get("name"))
    args = _arguments(call)
    turn.steps += 1
    step = turn.steps
    if name in changes.BY_NAME:
        if len(turn.cards) >= MAX_CARDS:
            raise Stop(Problem("too_many_changes"))
        yield {"type": "step", "id": step, "label": "Preparing a change", "state": "running"}
        label, content, ok = await _change(turn, name, args)
    elif name in READS:
        running = f"Looking up {tools.subject_of(READS[name], args or {})}"
        yield {"type": "step", "id": step, "label": running, "state": "running"}
        label, content, ok = await _read(turn, name, args)
    else:
        label, content, ok = "Couldn't use an unknown tool", {"error": f"There is no tool called {name}."}, False
    yield {"type": "step", "id": step, "label": label, "state": "done" if ok else "failed"}
    turn.add({"role": "tool", "tool_call_id": str(call.get("id")), "content": tools.wrap(name, content)})


async def _read(turn: Turn, name: str, args: dict[str, Any] | None) -> tuple[str, dict[str, Any], bool]:
    tool = READS[name]
    if args is None:
        return (
            f"Couldn't look up {tools.subject_of(tool, {})}",
            {"error": "The arguments weren't a JSON object."},
            False,
        )
    outcome = await tool.run(turn.api, args)
    return outcome.label, outcome.content, outcome.ok


async def _change(turn: Turn, name: str, args: dict[str, Any] | None) -> tuple[str, dict[str, Any], bool]:
    if args is None:
        return "Couldn't prepare a change", {"error": "The arguments weren't a JSON object."}, False
    try:
        card = await changes.BY_NAME[name].build(turn.api, args)
    except tools.BadArguments as error:
        return "Couldn't prepare a change", {"error": str(error)}, False
    turn.cards.append(card)
    waiting = "Shown to the person on a card. Nothing has changed: it waits for them to confirm or cancel it."
    return f"Prepared a change: {card.summary()}", {"change": card.summary(), "status": waiting}, True
