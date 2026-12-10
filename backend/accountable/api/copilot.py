"""The Copilot's routes (R57-R66), and the pieces each app holds for it.

None of them takes a database connection: the Copilot's own request holds no transaction
while it waits on the model, and each tool call is an API request with its own (R58, R3).
"""

import json
from collections.abc import AsyncIterator
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field, model_validator

from accountable.auth.person import CurrentPerson
from accountable.config import Settings
from accountable.copilot import conversation
from accountable.copilot.changes import ChangeExpired, Signer, make
from accountable.copilot.conversation import Copilot
from accountable.copilot.inprocess import api_client
from accountable.copilot.openrouter import OPENROUTER_URL, STANDIN_URL, OpenRouter
from accountable.copilot.standin import OpenRouterStandIn
from accountable.copilot.status import CopilotStatus
from accountable.errors import AppError

router = APIRouter(prefix="/api/copilot", tags=["copilot"])

QUESTION_LIMIT = 2000
BODY_LIMIT = 2_000_000


class TooLarge(AppError):
    status = 413
    code = "too_large"


class ChangeExpiredError(AppError):
    status = 409
    code = "change_expired"


def body_size(request: Request) -> None:
    """The conversation is capped before it's read."""
    length = request.headers.get("content-length")
    if length is None or not length.isdigit() or int(length) > BODY_LIMIT:
        raise TooLarge("The conversation is too long. Start a new conversation.")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class FunctionIn(Strict):
    name: Annotated[str, Field(max_length=100)]
    arguments: Annotated[str, Field(max_length=20_000)]


class ToolCallIn(Strict):
    id: Annotated[str, Field(max_length=200)]
    type: Literal["function"] = "function"
    function: FunctionIn


class MessageIn(Strict):
    role: Literal["user", "assistant", "tool", "app"]
    content: Annotated[str | None, Field(max_length=200_000)] = None
    tool_calls: Annotated[list[ToolCallIn] | None, Field(max_length=20)] = None
    tool_call_id: Annotated[str | None, Field(max_length=200)] = None


class MessagesIn(Strict):
    messages: Annotated[list[MessageIn], Field(min_length=1, max_length=500)]

    @model_validator(mode="after")
    def _ends_with_a_question(self) -> "MessagesIn":
        last = self.messages[-1]
        if last.role != "user" or not (last.content or "").strip():
            raise ValueError("The conversation must end with the person's message")
        if len(last.content or "") > QUESTION_LIMIT:
            raise ValueError(f"A message is at most {QUESTION_LIMIT:,} characters")
        return self


class ConfirmIn(Strict):
    change: Annotated[str, Field(max_length=20_000)]


def setup(app: FastAPI, settings: Settings) -> None:
    """The Copilot's client, key status and signing key. In test mode, the stand-in (R66)."""
    if settings.test_mode:
        standin = OpenRouterStandIn()
        app.state.openrouter_standin = standin
        client = OpenRouter(
            base_url=STANDIN_URL, key=standin.api_key, model=settings.openrouter_model, transport=standin.transport(app)
        )
    else:
        client = OpenRouter(
            base_url=OPENROUTER_URL, key=lambda: settings.openrouter_api_key, model=settings.openrouter_model
        )
    app.state.copilot = Copilot(client, CopilotStatus(client), Signer())


def _copilot(request: Request) -> Copilot:
    return request.app.state.copilot


def _api(request: Request):
    """The app's own API, as this person, in their time zone (R58)."""
    return api_client(request.app, request.headers.get("authorization", ""), request.headers.get("x-time-zone"))


@router.get("/status")
async def read_status(request: Request):
    return await _copilot(request).status.read()


async def _json_lines(events: AsyncIterator[dict[str, Any]]) -> AsyncIterator[bytes]:
    async for event in events:
        yield (json.dumps(event, ensure_ascii=False) + "\n").encode()


@router.post("/messages", dependencies=[Depends(body_size)])
async def send_message(body: MessagesIn, request: Request, person: CurrentPerson):
    history = [message.model_dump(exclude_none=True) for message in body.messages]

    async def events() -> AsyncIterator[dict[str, Any]]:
        async with _api(request) as api:
            async for event in conversation.answer(_copilot(request), api, person.id, history):
                yield event

    return StreamingResponse(
        _json_lines(events()),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/changes/confirm")
async def confirm_change(body: ConfirmIn, request: Request, person: CurrentPerson):
    try:
        change = _copilot(request).signer.take(body.change, person.id)
    except ChangeExpired as expired:
        raise ChangeExpiredError("This change has expired. Ask again.") from expired
    async with _api(request) as api:
        response = await make(api, change)
    return JSONResponse(response.json(), status_code=response.status_code)
