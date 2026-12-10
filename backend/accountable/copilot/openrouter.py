"""The client for OpenRouter: chat completions with tools, and the key's state (R64).

Only this module holds the key, and it sends it only to OPENROUTER_URL, or in test mode to
the stand-in in the same process (R66). It never logs a request's body or headers, and its
errors are built from OpenRouter's answer, never from the request.
"""

import asyncio
import logging
from collections.abc import Callable
from typing import Any

import httpx

from accountable.copilot.problems import OpenRouterFailed, Problem, error_in_answer, problem_for

OPENROUTER_URL = "https://openrouter.ai/api/v1"
STANDIN_URL = "http://localhost/openrouter/api/v1"
TIMEOUT_SECONDS = 60.0

# httpx logs each request's address at INFO, and a tool's address can hold words from a question.
logging.getLogger("httpx").setLevel(logging.WARNING)


class OpenRouter:
    def __init__(
        self,
        *,
        base_url: str,
        key: Callable[[], str | None],
        model: str,
        transport: httpx.AsyncBaseTransport | None = None,
        timeout: float = TIMEOUT_SECONDS,
    ):
        self.base_url = base_url
        self._key = key
        self.model = model
        self._transport = transport
        self.timeout = timeout

    @property
    def key_set(self) -> bool:
        return bool(self._key())

    async def chat(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        """One model request. The tools are required, so OpenRouter refuses a model that can't
        use them rather than quietly dropping them."""
        body = {
            "model": self.model,
            "messages": messages,
            "tools": tools,
            "provider": {"require_parameters": True},
        }
        answer = await self._request("POST", "/chat/completions", body)
        problem = error_in_answer(answer)
        if problem is not None:
            raise OpenRouterFailed(problem)
        return answer

    async def key_state(self) -> dict[str, Any]:
        """GET /key: the key's credit limit and today's free requests."""
        answer = await self._request("GET", "/key")
        data = answer.get("data")
        return data if isinstance(data, dict) else {}

    async def _request(self, method: str, path: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
        key = self._key()
        if not key:
            raise OpenRouterFailed(Problem("not_set_up"))
        try:
            async with asyncio.timeout(self.timeout):
                response = await self._send(method, path, body, key)
        except (TimeoutError, httpx.TimeoutException) as error:
            raise OpenRouterFailed(Problem("timed_out")) from error
        except httpx.HTTPError as error:
            raise OpenRouterFailed(Problem("unreachable")) from error
        answer = _json(response)
        if response.status_code >= 400:
            raise OpenRouterFailed(problem_for(response.status_code, answer, response.headers))
        return answer

    async def _send(self, method: str, path: str, body: dict[str, Any] | None, key: str) -> httpx.Response:
        async with httpx.AsyncClient(base_url=self.base_url, transport=self._transport, timeout=self.timeout) as client:
            return await client.request(method, path, json=body, headers={"Authorization": f"Bearer {key}"})


def _json(response: httpx.Response) -> dict[str, Any]:
    try:
        answer = response.json()
    except ValueError:
        return {}
    return answer if isinstance(answer, dict) else {}
