"""What a delete affects, and carrying it out (R33-R35, Concerns 1 and 2, Risk 16).

The linked records are:

| Record       | Linked records                                   |
|--------------|--------------------------------------------------|
| organization | its contacts, its deals                          |
| contact      | deals where they're the main contact, the notes, calls and emails on their timeline |
| deal         | its notes, calls and emails                      |

Modes: "all" deletes every linked record, "only" keeps them all but unlinks them,
"some" deletes the ticked ones and unlinks the rest.

Whatever the mode, these rules always hold:
- stage-change entries go with their deal and status-change entries with their contact;
- an activity that still has its other link stays on that one (Concern 2);
- an activity with no link left is deleted, and counted, so the dialog can say so;
- a deal kept elsewhere whose main contact is deleted loses its main contact (Risk 16);
- contacts and deals kept from a deleted organization get no organization (Concern 1);
- every row these rules change records the person whose delete it was as its last changer (R49);
- no delete removes a deal that another area's records hold, such as a deal with quotes (R97).
  The areas say what holds what (`holds.py`), and the routes pass it in, so these rules never
  name them. A deal that's held can't be deleted, and an organization's or a contact's choices
  that would delete one are refused, with the reason the dialog shows.

The caller runs `delete_record` inside one transaction, under the write lock, so a failure rolls
it all back, and a quote added while the dialog was open is seen.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any, Literal

from fastapi import HTTPException
from sqlalchemy import delete, or_, select, true, update
from sqlalchemy.engine import Connection

from accountable.db import activities, contacts, deals, organizations
from accountable.errors import ValidationFailed
from accountable.holds import Hold, Holding, holding, listed, plural
from accountable.records import USER_ACTIVITY_KINDS, changed, get_row

Kind = Literal["organization", "contact", "deal"]
Mode = Literal["all", "only", "some"]
TABLES = {"organization": organizations, "contact": contacts, "deal": deals}
LABELS = {"organization": "organization", "contact": "contact", "deal": "deal"}
GROUP_KEYS = ("contacts", "deals", "activities")


def _activity_label(row: Any) -> str:
    text = (row.description or "").strip().replace("\n", " ")
    kind = {"note": "Note", "call": "Call", "email": "Email"}[row.kind]
    return f"{kind}: {text[:60]}{'…' if len(text) > 60 else ''}"


def _linked(conn: Connection, kind: Kind, record_id: int) -> dict[str, list[dict[str, Any]]]:
    groups: dict[str, list[dict[str, Any]]] = {k: [] for k in GROUP_KEYS}
    if kind == "organization":
        groups["contacts"] = [
            {"id": r.id, "name": r.name}
            for r in conn.execute(
                select(contacts.c.id, contacts.c.name)
                .where(contacts.c.organization_id == record_id)
                .order_by(contacts.c.name_key)
            )
        ]
        groups["deals"] = [
            {"id": r.id, "name": r.name}
            for r in conn.execute(
                select(deals.c.id, deals.c.name).where(deals.c.organization_id == record_id).order_by(deals.c.name_key)
            )
        ]
    elif kind == "contact":
        groups["deals"] = [
            {"id": r.id, "name": r.name}
            for r in conn.execute(
                select(deals.c.id, deals.c.name).where(deals.c.main_contact_id == record_id).order_by(deals.c.name_key)
            )
        ]
        user_activities = select(activities.c.id, activities.c.kind, activities.c.description).where(
            activities.c.contact_id == record_id, activities.c.kind.in_(USER_ACTIVITY_KINDS)
        )
        groups["activities"] = [
            {"id": r.id, "name": _activity_label(r)}
            for r in conn.execute(user_activities.order_by(activities.c.occurred_at.desc()))
        ]
    else:
        user_activities = select(activities.c.id, activities.c.kind, activities.c.description).where(
            activities.c.deal_id == record_id, activities.c.kind.in_(USER_ACTIVITY_KINDS)
        )
        groups["activities"] = [
            {"id": r.id, "name": _activity_label(r)}
            for r in conn.execute(user_activities.order_by(activities.c.occurred_at.desc()))
        ]
    return groups


@dataclass
class Plan:
    organizations: set[int] = field(default_factory=set)
    contacts: set[int] = field(default_factory=set)
    deals: set[int] = field(default_factory=set)
    chosen_activities: set[int] = field(default_factory=set)
    # Worked out from the above:
    orphaned_activities: set[int] = field(default_factory=set)
    unlinked_activities: list[tuple[int, int | None, int | None]] = field(default_factory=list)
    deals_losing_contact: list[dict[str, Any]] = field(default_factory=list)


def _chosen(
    groups: dict[str, list[dict[str, Any]]], mode: Mode, delete_ids: dict[str, list[int]] | None
) -> dict[str, set[int]]:
    if mode == "all":
        return {k: {i["id"] for i in groups[k]} for k in GROUP_KEYS}
    if mode == "only":
        return {k: set() for k in GROUP_KEYS}
    if mode != "some":
        raise ValidationFailed({"mode": "Choose what to delete"})
    delete_ids = delete_ids or {}
    chosen: dict[str, set[int]] = {}
    for k in GROUP_KEYS:
        wanted = set(delete_ids.get(k) or [])
        allowed = {i["id"] for i in groups[k]}
        if not wanted <= allowed:
            raise ValidationFailed({"delete_ids": "Some of the chosen records aren't linked to this one"})
        chosen[k] = wanted
    unknown = set(delete_ids) - set(GROUP_KEYS)
    if unknown:
        raise ValidationFailed({"delete_ids": "Only contacts, deals and activities can be chosen"})
    return chosen


def _plan(conn: Connection, kind: Kind, record_id: int, mode: Mode, delete_ids) -> Plan:
    groups = _linked(conn, kind, record_id)
    chosen = _chosen(groups, mode, delete_ids)
    plan = Plan(contacts=chosen["contacts"], deals=chosen["deals"], chosen_activities=chosen["activities"])
    if kind == "organization":
        plan.organizations.add(record_id)
    elif kind == "contact":
        plan.contacts.add(record_id)
    else:
        plan.deals.add(record_id)

    # Notes, calls and emails that touch a deleted contact or deal, and weren't chosen.
    touching = conn.execute(
        select(activities.c.id, activities.c.contact_id, activities.c.deal_id).where(
            activities.c.kind.in_(USER_ACTIVITY_KINDS),
            activities.c.id.not_in(plan.chosen_activities) if plan.chosen_activities else true(),
            or_(activities.c.contact_id.in_(plan.contacts), activities.c.deal_id.in_(plan.deals)),
        )
    ).all()
    for row in touching:
        contact_left = None if row.contact_id in plan.contacts else row.contact_id
        deal_left = None if row.deal_id in plan.deals else row.deal_id
        if contact_left is None and deal_left is None:
            plan.orphaned_activities.add(row.id)
        else:
            plan.unlinked_activities.append((row.id, contact_left, deal_left))

    if plan.contacts:
        plan.deals_losing_contact = [
            {"id": r.id, "name": r.name}
            for r in conn.execute(
                select(deals.c.id, deals.c.name)
                .where(deals.c.main_contact_id.in_(plan.contacts), deals.c.id.not_in(plan.deals))
                .order_by(deals.c.name_key)
            )
            # Only deals the user can't see in the dialog's own lists need a note:
            # for a contact, its deals are listed and "keep" means "lose the main contact".
            if kind != "contact"
        ]
    return plan


def _held_deals(conn: Connection, holds: Sequence[Hold], deal_ids: set[int]) -> dict[int, list[Holding]]:
    """What holds each of these deals, for those that something holds (R97)."""
    held = {deal_id: holding(conn, holds, deals, deal_id) for deal_id in sorted(deal_ids)}
    return {deal_id: found for deal_id, found in held.items() if found}


def _many(noun: str) -> str:
    """The noun for more than one, "quotes" or "activities", spelled as plural() spells it."""
    return plural(2, noun).removeprefix("2 ")


def _what(held_by: list[Holding]) -> str:
    """ "2 quotes", or "2 quotes and 1 invoice"."""
    return listed([plural(item.count, item.noun) for item in held_by])


def _refusal(conn: Connection, kind: Kind, record_id: int, plan: Plan, held: dict[int, list[Holding]]) -> str | None:
    """Why this delete can't go ahead, in the words the dialog shows, or None if it can (R97).

    A held deal's own delete says what holds it. An organization's or a contact's names the
    deals it would delete that are held, in the order the dialog lists them.
    """
    if not held:
        return None
    if kind == "deal":
        return f"This deal has {_what(held[record_id])}, so it can't be deleted."
    named = conn.execute(select(deals.c.id, deals.c.name).where(deals.c.id.in_(held)).order_by(deals.c.name_key))
    first, *others = list(named)
    if not others:
        return f"{first.name} has {_what(held[first.id])}, so it can't be deleted."
    nouns = listed(list(dict.fromkeys(_many(item.noun) for found in held.values() for item in found)))
    rest = f"{len(others)} other deal" + ("s" if len(others) > 1 else "")
    return f"{first.name} and {rest} have {nouns}, so they can't be deleted."


def _summary(kind: Kind, record_id: int, plan: Plan, refused: str | None = None) -> dict[str, Any]:
    contacts_deleted = len(plan.contacts) - (1 if kind == "contact" else 0)
    deals_deleted = len(plan.deals) - (1 if kind == "deal" else 0)
    activities_deleted = len(plan.chosen_activities) + len(plan.orphaned_activities)
    return {
        "contacts": contacts_deleted,
        "deals": deals_deleted,
        "activities": activities_deleted,
        "activities_without_link": len(plan.orphaned_activities),
        "linked_records": contacts_deleted + deals_deleted + activities_deleted,
        "deals_losing_contact": plan.deals_losing_contact,
        # Why this choice can't go ahead, or None (R97).
        "refused": refused,
    }


def _held_itself(conn: Connection, kind: Kind, record_id: int, holds: Sequence[Hold]) -> str | None:
    """Why an organization or a contact that is itself held can't be deleted by any choice, such
    as an organization an issued invoice was billed to (R113). A held deal is said below."""
    if kind == "deal":
        return None
    own = holding(conn, holds, TABLES[kind], record_id)
    if not own:
        return None
    name = conn.execute(select(TABLES[kind].c.name).where(TABLES[kind].c.id == record_id)).scalar_one()
    return f"{name} has {_what(own)}, so it can't be deleted."


def _checked(conn: Connection, kind: Kind, record_id: int, plan: Plan, holds: Sequence[Hold]) -> dict[str, Any]:
    """The plan's summary, with why it's refused if it would delete a held record."""
    held = _held_deals(conn, holds, plan.deals)
    refused = _held_itself(conn, kind, record_id, holds) or _refusal(conn, kind, record_id, plan, held)
    return _summary(kind, record_id, plan, refused)


def links(conn: Connection, kind: Kind, record_id: int, holds: Sequence[Hold] = ()) -> dict[str, Any]:
    """What a delete would affect, for the dialog: the linked records by kind, what "Delete
    everything" and "Delete only this record" would each do, and what holds the record or any of
    its deals, so the dialog can say so and not offer what would delete them (R97)."""
    row = get_row(conn, TABLES[kind], record_id, LABELS[kind])
    groups = _linked(conn, kind, record_id)
    held = _held_deals(conn, holds, {deal["id"] for deal in groups["deals"]})
    for deal in groups["deals"]:
        deal["held_by"] = [item.model_dump() for item in held.get(deal["id"], [])]
    own = holding(conn, holds, TABLES[kind], record_id)
    return {
        "kind": kind,
        "id": record_id,
        "name": row["name"],
        "groups": groups,
        "has_links": any(groups[k] for k in GROUP_KEYS),
        "held_by": [item.model_dump() for item in own],
        "effects": {
            "all": _checked(conn, kind, record_id, _plan(conn, kind, record_id, "all", None), holds),
            "only": _checked(conn, kind, record_id, _plan(conn, kind, record_id, "only", None), holds),
        },
    }


def preview(
    conn: Connection, kind: Kind, record_id: int, mode: Mode, delete_ids=None, holds: Sequence[Hold] = ()
) -> dict[str, Any]:
    get_row(conn, TABLES[kind], record_id, LABELS[kind])
    return _checked(conn, kind, record_id, _plan(conn, kind, record_id, mode, delete_ids), holds)


def delete_record(
    conn: Connection,
    kind: Kind,
    record_id: int,
    mode: Mode,
    delete_ids=None,
    *,
    by: str | None,
    holds: Sequence[Hold] = (),
) -> dict[str, Any]:
    """Carries out the choice. Run it inside one transaction, under the write lock, so nothing
    can come to hold a deal between the check and the delete. A choice that would delete a held
    deal is refused with a 409, in the words the dialog shows, and changes nothing (R97)."""
    row = get_row(conn, TABLES[kind], record_id, LABELS[kind])
    plan = _plan(conn, kind, record_id, mode, delete_ids)
    summary = _checked(conn, kind, record_id, plan, holds)
    if summary["refused"] is not None:
        raise HTTPException(409, summary["refused"])

    gone = plan.chosen_activities | plan.orphaned_activities
    if gone:
        conn.execute(delete(activities).where(activities.c.id.in_(gone)))
    # System entries always go with their record.
    conn.execute(delete(activities).where(activities.c.kind == "stage_change", activities.c.deal_id.in_(plan.deals)))
    conn.execute(
        delete(activities).where(activities.c.kind == "status_change", activities.c.contact_id.in_(plan.contacts))
    )
    for activity_id, contact_id, deal_id in plan.unlinked_activities:
        conn.execute(
            update(activities)
            .where(activities.c.id == activity_id)
            .values(contact_id=contact_id, deal_id=deal_id, **changed(by))
        )
    if plan.contacts:
        conn.execute(
            update(deals)
            .where(deals.c.main_contact_id.in_(plan.contacts), deals.c.id.not_in(plan.deals))
            .values(main_contact_id=None, **changed(by))
        )
    if plan.organizations:
        conn.execute(
            update(contacts)
            .where(contacts.c.organization_id.in_(plan.organizations), contacts.c.id.not_in(plan.contacts))
            .values(organization_id=None, **changed(by))
        )
        conn.execute(
            update(deals)
            .where(deals.c.organization_id.in_(plan.organizations), deals.c.id.not_in(plan.deals))
            .values(organization_id=None, **changed(by))
        )
    if plan.deals:
        conn.execute(delete(deals).where(deals.c.id.in_(plan.deals)))
    if plan.contacts:
        conn.execute(delete(contacts).where(contacts.c.id.in_(plan.contacts)))
    if plan.organizations:
        conn.execute(delete(organizations).where(organizations.c.id.in_(plan.organizations)))

    return {"kind": kind, "id": record_id, "name": row["name"], **summary}
