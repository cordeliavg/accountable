"""Request bodies, with the checks from R12-R15, and the error shape.

Errors come back as {"error": {"code", "message", "fields"}}, where `fields` maps each
field name in the request to a short message the form shows beside that field.
"""

from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from accountable.errors import ValidationFailed
from accountable.fields import MAX_CENTS

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
Status = Literal["lead", "qualified", "customer"]
ActivityKind = Literal["note", "call", "email"]
RangeKey = Literal["3m", "6m", "12m", "ytd"]
Theme = Literal["light", "dark", "system"]

# The message for a missing or empty required field.
REQUIRED = {
    "name": "Enter a name",
    "organization_id": "Choose an organization",
    "value_cents": "Enter a value",
    "stage": "Choose a stage",
    "kind": "Choose note, call or email",
    "description": "Enter a description",
    "mode": "Choose what to delete",
    "dashboard_range": "Choose a range",
    "theme": "Choose light, dark or system",
}

# Friendlier messages for pydantic's error types, by field where it matters.
MESSAGES = {
    "value_cents": "Enter a value of 0 or more, in dollars and cents",
    "probability": "Enter a whole number from 0 to 100",
    "email": "Enter a valid email address, such as name@example.com",
    "stage": "Choose a stage",
    "status": "Choose lead, qualified or customer",
    "kind": "Choose note, call or email",
    "close_date": "Enter a date",
    "follow_up_date": "Enter a date",
    "occurred_at": "Enter a date and time",
    "close_from": "Enter a date, such as 2026-12-01",
    "close_to": "Enter a date, such as 2026-12-31",
    "due_from": "Enter a date, such as 2026-12-01",
    "due_to": "Enter a date, such as 2026-12-31",
    "idle_days": "Enter a whole number of days from 1 to 3650",
    "dashboard_range": "Choose 3 months, 6 months, 12 months or this year",
    "theme": "Choose light, dark or system",
}


def field_errors(errors: list[dict[str, Any]]) -> dict[str, str]:
    """Turns pydantic's errors into {field: message}, one message per field."""
    fields: dict[str, str] = {}
    for err in errors:
        loc = [str(p) for p in err.get("loc", ()) if p not in ("body", "query", "path")]
        name = loc[0] if loc else "request"
        if name in fields:
            continue
        kind = err.get("type", "")
        if kind == "missing":
            message = REQUIRED.get(name, "This is required")
        elif name in MESSAGES:
            message = MESSAGES[name]
        else:
            message = err.get("msg", "Check this field").removeprefix("Value error, ")
        fields[name] = message
    return fields


class Body(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    @field_validator("*", mode="before")
    @classmethod
    def _blank_is_none(cls, value: Any) -> Any:
        """An empty text box means "no value"."""
        if isinstance(value, str) and value.strip() == "":
            return None
        return value


Name = Annotated[str, Field(max_length=200)]
ShortText = Annotated[str | None, Field(default=None, max_length=300)]


# Organizations


class OrganizationIn(Body):
    name: Name | None = None
    website: ShortText = None
    industry: ShortText = None
    notes: Annotated[str | None, Field(default=None, max_length=5000)] = None


class OrganizationPatch(Body):
    name: Name | None = None
    website: ShortText = None
    industry: ShortText = None
    notes: Annotated[str | None, Field(default=None, max_length=5000)] = None


# Contacts


class ContactIn(Body):
    name: Name | None = None
    email: EmailStr | None = None
    phone: Annotated[str | None, Field(default=None, max_length=60)] = None
    job_title: ShortText = None
    organization_id: int | None = None
    status: Status = "lead"


class ContactPatch(Body):
    name: Name | None = None
    email: EmailStr | None = None
    phone: Annotated[str | None, Field(default=None, max_length=60)] = None
    job_title: ShortText = None
    organization_id: int | None = None
    status: Status | None = None


# Deals

# Up to $1 trillion, the most a product's price and a quote's subtotal can be, so a quote's
# acceptance can always set its deal's value (R81, R94). A BIGINT on Postgres (0004).
ValueCents = Annotated[int, Field(ge=0, le=MAX_CENTS)]
Probability = Annotated[int, Field(ge=0, le=100)]


class DealIn(Body):
    name: Name | None = None
    organization_id: int | None = None
    main_contact_id: int | None = None
    stage: Stage | None = None
    value_cents: ValueCents | None = None
    probability: Probability | None = None
    close_date: date | None = None


class DealPatch(Body):
    name: Name | None = None
    organization_id: int | None = None
    main_contact_id: int | None = None
    stage: Stage | None = None
    value_cents: ValueCents | None = None
    probability: Probability | None = None
    close_date: date | None = None


class MoveIn(Body):
    stage: Stage
    before_id: int | None = None
    after_id: int | None = None


# Activities


class ActivityIn(Body):
    kind: ActivityKind | None = None
    description: Annotated[str | None, Field(default=None, max_length=5000)] = None
    contact_id: int | None = None
    deal_id: int | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool = False
    also_on_contact: bool = True


class ActivityPatch(Body):
    kind: ActivityKind | None = None
    description: Annotated[str | None, Field(default=None, max_length=5000)] = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool | None = None


# Deletes and settings


class DeleteIn(Body):
    mode: Literal["all", "only", "some"]
    delete_ids: dict[str, list[int]] | None = None
    dry_run: bool = False


class SettingsIn(Body):
    """A PUT changes only the settings it is sent (R36, R45, R51)."""

    dashboard_range: RangeKey | None = None
    theme: Theme | None = None

    @model_validator(mode="after")
    def _at_least_one(self) -> "SettingsIn":
        if self.dashboard_range is None and self.theme is None:
            raise ValueError("Send a setting to save: dashboard_range or theme")
        return self


def check_required(body: BaseModel, names: tuple[str, ...], creating: bool) -> None:
    """Every missing required field at once, so the form can show them all (R12, R15).

    On a create each name must be given; on an edit, only the ones sent can't be blank.
    """
    sent = body.model_fields_set
    missing = {n: REQUIRED[n] for n in names if (creating or n in sent) and getattr(body, n) in (None, "")}
    if missing:
        raise ValidationFailed(missing)
