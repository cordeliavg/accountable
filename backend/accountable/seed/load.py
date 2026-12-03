"""Empties every table and loads the sample data, in one transaction.

It never deletes the database file, so it works while the app has it open, on every
system (Risk 12). Used by first start, `npm run seed` and the tests.
"""

from collections import Counter
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.engine import Connection

from accountable import clock
from accountable.db import activities, contacts, deals, organizations, settings
from accountable.search import fold, search_text
from accountable.seed.sample_data import (
    CLOSED_DEALS,
    CONTACT_ACTIVITY_TEMPLATES,
    CONTACTS,
    DEAL_ACTIVITY_TEMPLATES,
    FOLLOW_UPS,
    OFF_CONTACT_TIMELINE,
    OPEN_DEALS,
    ORG_NOTES,
    ORGANIZATIONS,
    at,
    closed_date,
    stage_path,
)

PROBABILITY = {"new": 10, "qualified": 25, "proposal": 50, "negotiation": 75, "won": 100, "lost": 0}


def _between(start: date, end: date, fraction: float) -> date:
    return start + timedelta(days=round((end - start).days * fraction))


def load_sample_data(conn: Connection, today: date | None = None, now: datetime | None = None) -> dict[str, int]:
    today = today or clock.today()
    now = now or clock.now()

    for table in (activities, deals, contacts, settings, organizations):
        conn.execute(table.delete())

    # Organizations
    org_ids: dict[str, int] = {}
    org_sites: dict[str, str] = {}
    for i, (key, name, industry, website) in enumerate(ORGANIZATIONS):
        created = at(today - timedelta(days=420 - i * 9), 15, now)
        notes = ORG_NOTES.get(key)
        org_ids[key] = conn.execute(
            organizations.insert().values(
                name=name,
                name_key=fold(name),
                website=website,
                industry=industry,
                notes=notes,
                search_text=search_text(name, website, industry, notes),
                created_at=created,
                updated_at=created,
            )
        ).inserted_primary_key[0]
        org_sites[key] = website

    # Contacts
    contact_ids: dict[str, int] = {}
    first_names: dict[str, str] = {}
    for i, (key, name, org_key, title, status) in enumerate(CONTACTS):
        first = name.split()[0]
        first_names[key] = first
        domain = org_sites[org_key] if org_key else "mail.example"
        email = f"{fold(first)}.{fold(name.split()[-1])}@{domain}"
        phone = f"+1 202 555 {100 + i:04d}"
        created = at(today - timedelta(days=380 - i * 6), 16, now)
        contact_ids[key] = conn.execute(
            contacts.insert().values(
                name=name,
                name_key=fold(name),
                email=email,
                phone=phone,
                job_title=title,
                organization_id=org_ids[org_key] if org_key else None,
                status=status,
                search_text=search_text(name, email, phone, title),
                created_at=created,
                updated_at=created,
            )
        ).inserted_primary_key[0]

    # Deals, with their stage history
    deal_ids: dict[str, int] = {}
    deal_spans: dict[str, tuple[date, date, str | None]] = {}
    positions: Counter[str] = Counter()
    became_customer: dict[str, tuple[date, int, str]] = {}

    def add_deal(name, org, contact, stage, dollars, created: date, close: date):
        created_at = at(created, 14, now)
        deal_id = conn.execute(
            deals.insert().values(
                name=name,
                name_key=fold(name),
                organization_id=org_ids[org],
                main_contact_id=contact_ids[contact] if contact else None,
                stage=stage,
                value_cents=dollars * 100,
                probability=PROBABILITY[stage],
                close_date=close,
                position=float(positions[stage]),
                search_text=search_text(name),
                created_at=created_at,
                updated_at=created_at,
            )
        ).inserted_primary_key[0]
        positions[stage] += 1
        deal_ids[name] = deal_id
        return deal_id

    def add_history(deal_id: int, path: list[str], start: date, end: date):
        steps = len(path) - 1
        for k in range(1, steps + 1):
            when = end if k == steps and path[-1] in ("won", "lost") else _between(start, end, k / (steps + 0.5))
            conn.execute(
                activities.insert().values(
                    kind="stage_change",
                    details={"from": path[k - 1], "to": path[k]},
                    deal_id=deal_id,
                    occurred_at=at(when, 17 + k % 3, now),
                    created_at=at(when, 17 + k % 3, now),
                )
            )

    for d in OPEN_DEALS:
        created = today - timedelta(days=d.created_days_ago)
        deal_id = add_deal(d.name, d.org, d.contact, d.stage, d.dollars, created, today + timedelta(days=d.close_in_days))
        add_history(deal_id, stage_path(d.start, d.stage), created, today - timedelta(days=1))
        deal_spans[d.name] = (created, today, d.contact)

    for d in CLOSED_DEALS:
        close = closed_date(today, d.months_ago, d.day)
        created = close - timedelta(days=d.length_days)
        deal_id = add_deal(d.name, d.org, d.contact, d.stage, d.dollars, created, close)
        add_history(deal_id, [*stage_path(d.start, d.from_stage), d.stage], created, close)
        deal_spans[d.name] = (created, close, d.contact)
        if d.stage == "won" and d.contact:
            earlier = became_customer.get(d.contact)
            if earlier is None or close < earlier[0]:
                became_customer[d.contact] = (close, deal_id, d.name)

    # "Became a customer" entries, from each customer's first won deal
    for contact_key, (when, deal_id, deal_name) in became_customer.items():
        moment = at(when, 18, now)
        conn.execute(
            activities.insert().values(
                kind="status_change",
                details={"from": "qualified", "to": "customer", "deal_id": deal_id, "deal_name": deal_name},
                contact_id=contact_ids[contact_key],
                occurred_at=moment,
                created_at=moment,
            )
        )

    def add_activity(kind, text, contact_id, deal_id, occurred: datetime, follow_up=None, done=False):
        conn.execute(
            activities.insert().values(
                kind=kind,
                description=text,
                contact_id=contact_id,
                deal_id=deal_id,
                occurred_at=occurred,
                follow_up_date=follow_up,
                follow_up_done=done,
                created_at=occurred,
            )
        )

    # Two notes, calls or emails on every deal
    for i, (name, (start, end, contact)) in enumerate(deal_spans.items()):
        first = first_names[contact] if contact else "the team"
        on_contact = contact is not None and name not in OFF_CONTACT_TIMELINE
        for k, (kind, text) in enumerate(DEAL_ACTIVITY_TEMPLATES[i % len(DEAL_ACTIVITY_TEMPLATES)]):
            when = _between(start, end, (k + 1) / 3)
            filled = text.format(deal=name, first=first)
            add_activity(
                kind,
                filled[0].upper() + filled[1:],
                contact_ids[contact] if on_contact else None,
                deal_ids[name],
                at(when, 15 + 3 * k, now),
            )

    # One note, call or email for most contacts
    for j, (key, *_rest) in enumerate(CONTACTS):
        if j % 3 == 2:
            continue
        kind, text = CONTACT_ACTIVITY_TEMPLATES[j % len(CONTACT_ACTIVITY_TEMPLATES)]
        days_ago = 3 + (j * 7) % 60
        add_activity(kind, text.format(first=first_names[key]), contact_ids[key], None, at(today - timedelta(days=days_ago), 16, now))

    # Follow-ups
    for kind, text, deal_name, contact_key, days_ago, follow_in, done in FOLLOW_UPS:
        if deal_name:
            contact = deal_spans[deal_name][2]
            contact_id = contact_ids[contact] if contact else None
            deal_id = deal_ids[deal_name]
        else:
            contact_id, deal_id = contact_ids[contact_key], None
        add_activity(
            kind,
            text,
            contact_id,
            deal_id,
            at(today - timedelta(days=days_ago), 16, now),
            follow_up=today + timedelta(days=follow_in),
            done=done,
        )

    return counts(conn)


def counts(conn: Connection) -> dict[str, int]:
    def n(table, *where):
        return conn.execute(select(func.count()).select_from(table).where(*where)).scalar_one()

    return {
        "organizations": n(organizations),
        "contacts": n(contacts),
        "deals": n(deals),
        "activities": n(activities, activities.c.kind.in_(("note", "call", "email"))),
        "stage_and_status_changes": n(activities, activities.c.kind.in_(("stage_change", "status_change"))),
    }
