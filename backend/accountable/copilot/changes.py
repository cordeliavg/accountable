"""The change tools (R61): each turns the model's request into a card the person confirms.

A card is written by the app from the record as the API returns it: its title, the record
as a link, each field that changes with its current and new value, and what the rules will
do too (R25, R26). Only the new values come from the model. Nothing is sent to the API until
the person confirms.

The change is signed (HMAC-SHA256, with a key made when the server starts) with the person's
id, the API call to make, an id and an expiry 15 minutes ahead. `Signer.confirm` makes it
once, for that person, before it expires, through the app's own API. A restart expires every
card, since the key is new.
"""

import base64
import hashlib
import hmac
import json
import secrets
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import date
from typing import Any

import httpx

from accountable import clock
from accountable.copilot.formats import MISSING, day, money, percent
from accountable.copilot.tools import ID, STAGE, BadArguments, api_error, named, record_id, stage_name
from accountable.money import MoneyError, to_cents
from accountable.rules.stages import CLOSED_STAGES, default_probability

EXPIRES_SECONDS = 15 * 60
STATUSES = ("lead", "qualified", "customer")
ACTIVITY_TITLES = {"note": "Add note", "call": "Add call", "email": "Add email"}


class ChangeExpired(Exception):
    """Not a change this server signed for this person in the last 15 minutes, or already made."""


@dataclass
class Card:
    title: str
    record: dict[str, Any] | None
    method: str
    path: str
    body: dict[str, Any]
    fields: list[dict[str, Any]] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    def summary(self) -> str:
        """ "Move deal: Atlas renewal", for the conversation once it's settled."""
        return f"{self.title}: {self.record['name']}" if self.record else self.title


def change(label: str, before: Any, after: Any, mono: bool = False) -> dict[str, Any]:
    return {"label": label, "from": MISSING if before in (None, "") else str(before), "to": str(after), "mono": mono}


def new(label: str, value: Any, mono: bool = False) -> dict[str, Any]:
    return {"label": label, "from": None, "to": str(value), "mono": mono}


# The model's values


def text(args: dict[str, Any], name: str, limit: int = 300, required: bool = False) -> str | None:
    value = args.get(name)
    if value is None or (isinstance(value, str) and not value.strip()):
        if required:
            raise BadArguments(f"{name} is required")
        return None
    if not isinstance(value, str):
        raise BadArguments(f"{name} must be text")
    if len(value) > limit:
        raise BadArguments(f"{name} must be at most {limit} characters")
    return value.strip()


def iso_day(args: dict[str, Any], name: str) -> str | None:
    value = text(args, name, 10)
    if value is None:
        return None
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError as error:
        raise BadArguments(f"{name} must be an ISO date, such as 2026-12-31") from error


def cents(args: dict[str, Any], name: str = "value") -> int | None:
    value = args.get(name)
    if value is None:
        return None
    try:
        return to_cents(value)
    except MoneyError as error:
        raise BadArguments(f"{name}: {error}") from error


def whole(args: dict[str, Any], name: str, low: int, high: int) -> int | None:
    value = args.get(name)
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise BadArguments(f"{name} must be a whole number from {low} to {high}")
    return value


def choice(args: dict[str, Any], name: str, options: tuple[str, ...]) -> str | None:
    value = args.get(name)
    if value is None:
        return None
    if value not in options:
        raise BadArguments(f"{name} must be one of: {', '.join(options)}")
    return value


async def fetch(api: httpx.AsyncClient, path: str) -> dict[str, Any]:
    response = await api.get(path)
    if response.status_code >= 400:
        raise BadArguments(api_error(response)["error"])
    return response.json()


def link(kind: str, record: dict[str, Any]) -> dict[str, Any]:
    return {"kind": kind, "id": record["id"], "name": record["name"]}


# What the rules do too


async def stage_notes(api: httpx.AsyncClient, stage: str, close_given: bool, contact_id: int | None) -> list[str]:
    """R25 and R26, named for this deal."""
    if stage not in CLOSED_STAGES:
        return []
    name = stage_name(stage)
    notes = [] if close_given else [f"Moving to {name} sets the close date to today."]
    if stage == "won" and contact_id is not None:
        contact = await fetch(api, f"/api/contacts/{contact_id}")
        if contact["status"] != "customer":
            notes.append(f"Moving to Won makes {contact['name']}, the main contact, a customer.")
    return notes


# Each change


async def move_deal(api: httpx.AsyncClient, args: dict[str, Any]) -> Card:
    deal = await fetch(api, f"/api/deals/{record_id(args, 'deal_id')}")
    stage = choice(args, "stage", tuple(STAGE["enum"]))
    if stage is None:
        raise BadArguments("stage is required")
    if stage == deal["stage"]:
        raise BadArguments(f"The deal is already at {stage_name(stage)}")
    card = Card("Move deal", link("deal", deal), "POST", f"/api/deals/{deal['id']}/move", {"stage": stage})
    card.fields.append(change("Stage", stage_name(deal["stage"]), stage_name(stage)))
    probability = default_probability(stage)
    if probability != deal["probability"]:
        card.fields.append(change("Probability", percent(deal["probability"]), percent(probability), mono=True))
    if stage in CLOSED_STAGES:
        card.fields.append(change("Close date", day(deal["close_date"]), day(clock.today()), mono=True))
    card.notes = await stage_notes(api, stage, False, (deal.get("main_contact") or {}).get("id"))
    return card


async def _reference(api: httpx.AsyncClient, kind: str, record: int | None) -> str | None:
    if record is None:
        return None
    return (await fetch(api, f"/api/{kind}s/{record}"))["name"]


def _optional_id(args: dict[str, Any], name: str) -> int | None:
    return None if args.get(name) is None else record_id(args, name)


async def deal_values(api: httpx.AsyncClient, args: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """The deal's fields the model gave, for the API and as the card shows them."""
    value_cents, probability = cents(args), whole(args, "probability", 0, 100)
    close_date = iso_day(args, "close_date")
    organization_id = _optional_id(args, "organization_id")
    main_contact_id = _optional_id(args, "main_contact_id")
    values: dict[str, Any] = {
        "name": text(args, "name", 200),
        "value_cents": value_cents,
        "probability": probability,
        "close_date": close_date,
        "organization_id": organization_id,
        "main_contact_id": main_contact_id,
    }
    shown: dict[str, Any] = {
        "Name": values["name"],
        "Value": None if value_cents is None else money(value_cents),
        "Probability": None if probability is None else percent(probability),
        "Close date": None if close_date is None else day(close_date),
        "Organization": await _reference(api, "organization", organization_id),
        "Main contact": await _reference(api, "contact", main_contact_id),
    }
    return {k: v for k, v in values.items() if v is not None}, shown


MONO = ("Value", "Probability", "Close date")


async def add_deal(api: httpx.AsyncClient, args: dict[str, Any]) -> Card:
    values, shown = await deal_values(api, args)
    stage = choice(args, "stage", tuple(STAGE["enum"])) or "new"
    for name in ("name", "organization_id", "value_cents"):
        if name not in values:
            raise BadArguments(f"{name.removesuffix('_cents').removesuffix('_id')} is required")
    card = Card("Add deal", None, "POST", "/api/deals", {**values, "stage": stage})
    card.fields = [new(label, value, label in MONO) for label, value in shown.items() if value is not None]
    card.fields.insert(1, new("Stage", stage_name(stage)))
    if "probability" not in values:
        card.fields.append(new("Probability", percent(default_probability(stage)), mono=True))
    card.notes = await stage_notes(api, stage, "close_date" in values, values.get("main_contact_id"))
    return card


async def edit_deal(api: httpx.AsyncClient, args: dict[str, Any]) -> Card:
    deal = await fetch(api, f"/api/deals/{record_id(args, 'deal_id')}")
    values, shown = await deal_values(api, args)
    current = {
        "Name": deal["name"],
        "Value": money(deal["value_cents"]),
        "Probability": percent(deal["probability"]),
        "Close date": day(deal["close_date"]) if deal["close_date"] else None,
        "Organization": named(deal.get("organization")),
        "Main contact": named(deal.get("main_contact")),
    }
    fields = [
        change(label, current[label], value, label in MONO)
        for label, value in shown.items()
        if value is not None and value != current[label]
    ]
    return _edit("Edit deal", link("deal", deal), f"/api/deals/{deal['id']}", values, fields)


def _edit(title: str, record: dict[str, Any], path: str, values: dict[str, Any], fields: list) -> Card:
    if not fields:
        raise BadArguments("Nothing would change: give at least one new value")
    return Card(title, record, "PATCH", path, values, fields=fields)


# Each field's label on the card, and its longest length, as the API allows.
ORGANIZATION_FIELDS = {"name": ("Name", 200), "website": ("Website", 300), "industry": ("Industry", 300)}
ORGANIZATION_FIELDS["notes"] = ("Notes", 5000)


def organization_values(args: dict[str, Any]) -> dict[str, str]:
    values = {name: text(args, name, limit) for name, (_, limit) in ORGANIZATION_FIELDS.items()}
    return {k: v for k, v in values.items() if v is not None}


def _label(name: str) -> str:
    return ORGANIZATION_FIELDS[name][0]


async def add_organization(api: httpx.AsyncClient, args: dict[str, Any]) -> Card:
    values = organization_values(args)
    if "name" not in values:
        raise BadArguments("name is required")
    card = Card("Add organization", None, "POST", "/api/organizations", values)
    card.fields = [new(_label(name), value) for name, value in values.items()]
    return card


async def edit_organization(api: httpx.AsyncClient, args: dict[str, Any]) -> Card:
    org = await fetch(api, f"/api/organizations/{record_id(args, 'organization_id')}")
    values = organization_values(args)
    fields = [change(_label(k), org.get(k), v) for k, v in values.items() if v != org.get(k)]
    path = f"/api/organizations/{org['id']}"
    return _edit("Edit organization", link("organization", org), path, values, fields)


CONTACT_LABELS = {
    "name": "Name",
    "email": "Email",
    "phone": "Phone",
    "job_title": "Job title",
    "status": "Status",
    "organization_id": "Organization",
}


async def contact_values(api: httpx.AsyncClient, args: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    organization_id = _optional_id(args, "organization_id")
    values: dict[str, Any] = {
        "name": text(args, "name", 200),
        "email": text(args, "email", 320),
        "phone": text(args, "phone", 60),
        "job_title": text(args, "job_title"),
        "status": choice(args, "status", STATUSES),
        "organization_id": organization_id,
    }
    values = {k: v for k, v in values.items() if v is not None}
    shown: dict[str, Any] = {CONTACT_LABELS[k]: v for k, v in values.items() if k != "organization_id"}
    if organization_id is not None:
        shown["Organization"] = await _reference(api, "organization", organization_id)
    return values, shown


async def add_contact(api: httpx.AsyncClient, args: dict[str, Any]) -> Card:
    values, shown = await contact_values(api, args)
    if "name" not in values:
        raise BadArguments("name is required")
    values.setdefault("status", "lead")
    shown.setdefault("Status", "lead")
    card = Card("Add contact", None, "POST", "/api/contacts", values)
    card.fields = [new(label, value) for label, value in shown.items()]
    return card


async def edit_contact(api: httpx.AsyncClient, args: dict[str, Any]) -> Card:
    contact = await fetch(api, f"/api/contacts/{record_id(args, 'contact_id')}")
    values, shown = await contact_values(api, args)
    current = {CONTACT_LABELS[k]: contact.get(k) for k in CONTACT_LABELS if k != "organization_id"}
    current["Organization"] = named(contact.get("organization"))
    fields = [change(label, current[label], value) for label, value in shown.items() if value != current[label]]
    path = f"/api/contacts/{contact['id']}"
    return _edit("Edit contact", link("contact", contact), path, values, fields)


async def log_activity(api: httpx.AsyncClient, args: dict[str, Any]) -> Card:
    kind = choice(args, "kind", tuple(ACTIVITY_TITLES)) or "note"
    description = text(args, "description", 5000, required=True)
    follow_up = iso_day(args, "follow_up_date")
    deal_id, contact_id = _optional_id(args, "deal_id"), _optional_id(args, "contact_id")
    if (deal_id is None) == (contact_id is None):
        raise BadArguments("Give either deal_id or contact_id")
    on = "deal" if deal_id is not None else "contact"
    record = await fetch(api, f"/api/{on}s/{deal_id or contact_id}")
    body = {"kind": kind, "description": description, f"{on}_id": record["id"], "follow_up_date": follow_up}
    card = Card(ACTIVITY_TITLES[kind], link(on, record), "POST", "/api/activities", body)
    card.fields = [new(kind.capitalize(), description)]
    if follow_up:
        card.fields.append(new("Follow-up", day(follow_up), mono=True))
    return card


async def mark_follow_up_done(api: httpx.AsyncClient, args: dict[str, Any]) -> Card:
    activity = await fetch(api, f"/api/activities/{record_id(args, 'activity_id')}")
    if not activity.get("follow_up_date") or activity.get("follow_up_done"):
        raise BadArguments("That activity has no follow-up waiting")
    kind, ref = ("deal", activity["deal"]) if activity.get("deal") else ("contact", activity["contact"])
    path = f"/api/activities/{activity['id']}"
    card = Card("Mark follow-up done", link(kind, ref), "PATCH", path, {"follow_up_done": True})
    card.fields = [
        new(activity["kind"].capitalize(), activity.get("description") or ""),
        change("Follow-up", f"Due {day(activity['follow_up_date'])}", "Done", mono=True),
    ]
    return card


# The tools the model sees


@dataclass(frozen=True)
class ChangeTool:
    name: str
    description: str
    parameters: dict[str, Any]
    build: Callable[[httpx.AsyncClient, dict[str, Any]], Awaitable[Card]]

    def schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {"name": self.name, "description": self.description, "parameters": self.parameters},
        }


def _object(properties: dict[str, Any], required: tuple[str, ...]) -> dict[str, Any]:
    return {"type": "object", "properties": properties, "required": list(required), "additionalProperties": False}


STRING = {"type": "string"}
DATE = {"type": "string", "description": "An ISO date, such as 2026-12-31"}
DOLLARS = {"type": "number", "minimum": 0, "description": "In US dollars, such as 12500.50"}
PROBABILITY = {"type": "integer", "minimum": 0, "maximum": 100}
STATUS = {"type": "string", "enum": list(STATUSES)}
CONFIRM = " Nothing changes until the person confirms the card the app shows them."
DEAL_FIELDS = {
    "name": STRING,
    "value": DOLLARS,
    "probability": PROBABILITY,
    "close_date": DATE,
    "organization_id": ID,
    "main_contact_id": ID,
}
CONTACT_FIELDS = {
    "name": STRING,
    "email": STRING,
    "phone": STRING,
    "job_title": STRING,
    "status": STATUS,
    "organization_id": ID,
}
ORGANIZATION_PROPERTIES = {"name": STRING, "website": STRING, "industry": STRING, "notes": STRING}

CHANGE_TOOLS: tuple[ChangeTool, ...] = (
    ChangeTool(
        "move_deal",
        "Move one deal to another stage, Won and Lost included." + CONFIRM,
        _object({"deal_id": ID, "stage": STAGE}, ("deal_id", "stage")),
        move_deal,
    ),
    ChangeTool(
        "add_deal",
        "Add a deal to an organization, at the New stage unless another is given." + CONFIRM,
        _object({**DEAL_FIELDS, "stage": STAGE}, ("name", "organization_id", "value")),
        add_deal,
    ),
    ChangeTool(
        "edit_deal",
        "Change one deal's name, value, probability, close date, organization or main contact. "
        "Use move_deal for its stage." + CONFIRM,
        _object({"deal_id": ID, **DEAL_FIELDS}, ("deal_id",)),
        edit_deal,
    ),
    ChangeTool(
        "add_organization",
        "Add an organization." + CONFIRM,
        _object(ORGANIZATION_PROPERTIES, ("name",)),
        add_organization,
    ),
    ChangeTool(
        "edit_organization",
        "Change one organization's name, website, industry or notes." + CONFIRM,
        _object({"organization_id": ID, **ORGANIZATION_PROPERTIES}, ("organization_id",)),
        edit_organization,
    ),
    ChangeTool(
        "add_contact",
        "Add a contact, a lead unless another status is given." + CONFIRM,
        _object(CONTACT_FIELDS, ("name",)),
        add_contact,
    ),
    ChangeTool(
        "edit_contact",
        "Change one contact's name, email, phone, job title, status or organization." + CONFIRM,
        _object({"contact_id": ID, **CONTACT_FIELDS}, ("contact_id",)),
        edit_contact,
    ),
    ChangeTool(
        "log_activity",
        "Add a note, call or email to one contact or one deal, with an optional follow-up date." + CONFIRM,
        _object(
            {
                "kind": {"type": "string", "enum": list(ACTIVITY_TITLES)},
                "description": STRING,
                "contact_id": ID,
                "deal_id": ID,
                "follow_up_date": DATE,
            },
            ("kind", "description"),
        ),
        log_activity,
    ),
    ChangeTool(
        "mark_follow_up_done",
        "Mark one note's, call's or email's follow-up done, by its activity_id." + CONFIRM,
        _object({"activity_id": ID}, ("activity_id",)),
        mark_follow_up_done,
    ),
)
BY_NAME = {tool.name: tool for tool in CHANGE_TOOLS}


# Signing and confirming


def _encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def _decode(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


class Signer:
    """Signs each card's change, and lets each be made once, by its person, within 15 minutes."""

    def __init__(self, wall_clock: Callable[[], float] = time.time):
        self._key = secrets.token_bytes(32)
        self._clock = wall_clock
        self._used: dict[str, float] = {}

    def sign(self, card: Card, person_id: str) -> str:
        payload = {
            "person": person_id,
            "method": card.method,
            "path": card.path,
            "body": card.body,
            "id": secrets.token_urlsafe(12),
            "expires": self._clock() + EXPIRES_SECONDS,
        }
        raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode()
        return f"{_encode(raw)}.{_encode(self._mac(raw))}"

    def take(self, token: str, person_id: str) -> dict[str, Any]:
        """The change to make, used up at once so a second confirmation can't make it again."""
        payload = self._opened(token)
        now = self._clock()
        self._used = {key: expires for key, expires in self._used.items() if expires > now}
        if payload.get("person") != person_id or payload.get("expires", 0) <= now or payload["id"] in self._used:
            raise ChangeExpired()
        self._used[payload["id"]] = payload["expires"]
        return payload

    def _opened(self, token: str) -> dict[str, Any]:
        try:
            encoded, mac = token.split(".")
            raw = _decode(encoded)
            if not hmac.compare_digest(_decode(mac), self._mac(raw)):
                raise ChangeExpired()
            payload = json.loads(raw)
        except (ValueError, TypeError) as error:
            raise ChangeExpired() from error
        if not isinstance(payload, dict) or "id" not in payload:
            raise ChangeExpired()
        return payload

    def _mac(self, raw: bytes) -> bytes:
        return hmac.new(self._key, raw, hashlib.sha256).digest()


def card_json(card: Card, token: str) -> dict[str, Any]:
    return {
        "title": card.title,
        "record": card.record,
        "fields": card.fields,
        "notes": card.notes,
        "summary": card.summary(),
        "change": token,
    }


async def make(api: httpx.AsyncClient, change: dict[str, Any]) -> httpx.Response:
    """The confirmed change, through the same route the app uses."""
    return await api.request(change["method"], change["path"], json=change["body"])
