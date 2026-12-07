"""Stages and every change to a deal's stage (R23-R27, R31, Risks 2 and 3).

- Each stage has a default probability. A change of stage sets it, unless the same
  edit also typed a different probability (Risk 2). Won and Lost are always 100 and 0.
- Every change of stage adds a stage-change entry, stored as data {"from", "to"}.
- Moving to Won or Lost sets the close date to today, unless the same edit typed one.
  After that the date can be changed but not removed.
- Moving to Won makes the main contact a customer, once.
- Reopening keeps the close date and the customer status.
- A deal created at Won or Lost is treated like a move, with one "Created in" entry.
- Every row added or changed, by the edit or by these rules, records the person whose
  save it was (`by`, R49).
"""

from dataclasses import dataclass
from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.engine import Connection

from accountable import clock
from accountable.db import activities, contacts, deals, insert_one
from accountable.errors import ValidationFailed
from accountable.records import add_status_change, added, changed, get_row, require_contact, require_organization
from accountable.rules import ordering
from accountable.search import fold, search_text


@dataclass(frozen=True)
class Stage:
    key: str
    name: str
    probability: int
    closed: bool


STAGES: tuple[Stage, ...] = (
    Stage("new", "New", 10, False),
    Stage("qualified", "Qualified", 25, False),
    Stage("proposal", "Proposal", 50, False),
    Stage("negotiation", "Negotiation", 75, False),
    Stage("won", "Won", 100, True),
    Stage("lost", "Lost", 0, True),
)
BY_KEY = {s.key: s for s in STAGES}
ORDER = {s.key: i for i, s in enumerate(STAGES)}
OPEN_STAGES = tuple(s.key for s in STAGES if not s.closed)
CLOSED_STAGES = ("won", "lost")
DEAL_FIELDS = ("name", "organization_id", "main_contact_id", "stage", "value_cents", "probability", "close_date")


def default_probability(stage: str) -> int:
    return BY_KEY[stage].probability


def _require_stage(stage: str) -> None:
    if stage not in BY_KEY:
        raise ValidationFailed({"stage": "Choose a stage"})


def _derived(values: dict[str, Any]) -> dict[str, Any]:
    return {"name_key": fold(values["name"]), "search_text": search_text(values["name"])}


def _add_stage_entry(conn: Connection, deal_id: int, from_stage: str | None, to_stage: str, by: str | None) -> None:
    stamp = added(by)
    conn.execute(
        activities.insert().values(
            kind="stage_change",
            details={"from": from_stage, "to": to_stage},
            deal_id=deal_id,
            occurred_at=stamp["created_at"],
            **stamp,
        )
    )


def _make_customer(conn: Connection, contact_id: int | None, deal_id: int, deal_name: str, by: str | None) -> None:
    """Won makes the main contact a customer, if they aren't one already (R26)."""
    if contact_id is None:
        return
    row = conn.execute(select(contacts.c.status).where(contacts.c.id == contact_id)).first()
    if row is None or row.status == "customer":
        return
    conn.execute(contacts.update().where(contacts.c.id == contact_id).values(status="customer", **changed(by)))
    add_status_change(conn, contact_id, row.status, "customer", deal_id=deal_id, deal_name=deal_name, by=by)


def _closing_date(old_close: date | None, typed_close: date | None, typed_given: bool) -> date:
    """Won or Lost sets the close date to today, unless the same edit typed a different one."""
    if typed_given and typed_close is not None and typed_close != old_close:
        return typed_close
    return clock.today()


def create_deal(
    conn: Connection,
    *,
    name: str,
    organization_id: int | None,
    value_cents: int,
    stage: str,
    main_contact_id: int | None = None,
    probability: int | None = None,
    close_date: date | None = None,
    by: str | None,
) -> int:
    """Adds a deal at the top of its column (R30)."""
    _require_stage(stage)
    if organization_id is None:
        raise ValidationFailed({"organization_id": "Choose an organization"})
    require_organization(conn, organization_id)
    require_contact(conn, main_contact_id, "main_contact_id")

    closed = stage in CLOSED_STAGES
    if closed or probability is None:
        probability = default_probability(stage)
    if closed and close_date is None:
        close_date = clock.today()

    values = {
        "name": name,
        "organization_id": organization_id,
        "main_contact_id": main_contact_id,
        "stage": stage,
        "value_cents": value_cents,
        "probability": probability,
        "close_date": close_date,
        "position": ordering.top_position(conn, stage),
        **added(by),
    }
    values.update(_derived(values))
    deal_id = insert_one(conn, deals.insert().values(**values))

    if closed:
        # Risk 3: "Created in Won", stored like a stage change with no "from".
        _add_stage_entry(conn, deal_id, None, stage, by)
        if stage == "won":
            _make_customer(conn, main_contact_id, deal_id, name, by)
    return deal_id


def _stage_change(conn: Connection, deal, new_stage: str, changes: dict[str, Any], by: str | None) -> dict[str, Any]:
    """The updates for a change of stage, plus its timeline entries and contact change."""
    updates: dict[str, Any] = {"stage": new_stage}
    typed_probability = changes.get("probability")
    if new_stage in CLOSED_STAGES:
        updates["probability"] = default_probability(new_stage)
        updates["close_date"] = _closing_date(deal["close_date"], changes.get("close_date"), "close_date" in changes)
    elif typed_probability is not None and typed_probability != deal["probability"]:
        updates["probability"] = typed_probability
    else:
        updates["probability"] = default_probability(new_stage)

    _add_stage_entry(conn, deal["id"], deal["stage"], new_stage, by)
    if new_stage == "won":
        contact_id = changes.get("main_contact_id", deal["main_contact_id"])
        _make_customer(conn, contact_id, deal["id"], changes.get("name") or deal["name"], by)
    return updates


def update_deal(conn: Connection, deal_id: int, changes: dict[str, Any], *, by: str | None) -> None:
    """Edits a deal. A change of stage follows the same rules as a move, and the deal
    goes to the top of its new column (R31)."""
    deal = get_row(conn, deals, deal_id, "deal")
    values = {k: changes[k] for k in DEAL_FIELDS if k in changes}

    if "stage" in values and values["stage"] is None:
        values.pop("stage")
    if "stage" in values:
        _require_stage(values["stage"])
    if "organization_id" in values:
        require_organization(conn, values["organization_id"])
    if "main_contact_id" in values:
        require_contact(conn, values["main_contact_id"], "main_contact_id")
    if values.get("organization_id", deal["organization_id"]) is None:
        # Concern 1: a deal left without an organization asks for one when edited.
        raise ValidationFailed({"organization_id": "Choose an organization"})
    if "value_cents" in values and values["value_cents"] is None:
        raise ValidationFailed({"value_cents": "Enter a value"})
    if "probability" in values and values["probability"] is None:
        values.pop("probability")

    new_stage = values.get("stage", deal["stage"])
    if new_stage != deal["stage"]:
        values.update(_stage_change(conn, deal, new_stage, changes, by))
        values["position"] = ordering.top_position(conn, new_stage, exclude_id=deal_id)
    elif new_stage in CLOSED_STAGES:
        values["probability"] = default_probability(new_stage)
        if "close_date" in values and values["close_date"] is None:
            # The board and the dashboard place a closed deal by its close date, so it
            # can be changed but not removed (R25, R39).
            raise ValidationFailed({"close_date": "Enter the date it closed"})

    merged = {**dict(deal), **values}
    values.update(_derived(merged), **changed(by))
    conn.execute(deals.update().where(deals.c.id == deal_id).values(**values))


def move_deal(
    conn: Connection,
    deal_id: int,
    stage: str,
    before_id: int | None = None,
    after_id: int | None = None,
    *,
    by: str | None,
) -> None:
    """A drag on the board: changes stage and place in one transaction (R29)."""
    _require_stage(stage)
    deal = get_row(conn, deals, deal_id, "deal")
    values: dict[str, Any] = {}
    if stage != deal["stage"]:
        values.update(_stage_change(conn, deal, stage, {}, by))
    values["position"] = ordering.drop_position(conn, stage, deal_id, before_id, after_id)
    values.update(changed(by))
    conn.execute(deals.update().where(deals.c.id == deal_id).values(**values))
