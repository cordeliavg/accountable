"""Empties the record tables and loads the sample data, in one transaction: the CRM's, then
the price list's, the quotes', the invoices' and the bills', from the course (docs/specs/sample-data.md).

People and their settings are kept (R4, R51), and so are the company settings, which are the
business's details, not sample records (R79). The books go with the records, and the opening
balance's entry is posted again from the settings kept, so the books agree with them (R125).
The sample rows have no person: they show "Sample data" (R49). It never deletes a SQLite
database file, so it works while the app has it open, on every system (Risk 12). Used by first
start, `npm run seed` and the tests.
"""

from collections import Counter
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.engine import Connection

from accountable import clock
from accountable.bills import sample_data as sample_bills
from accountable.bills.tables import bills
from accountable.books import post as books_post
from accountable.books.tables import journal_entries, journal_lines
from accountable.company.tables import company_settings, number_counters
from accountable.db import activities, contacts, deals, insert_one, organizations
from accountable.invoices import sample_data as sample_invoices
from accountable.invoices.tables import invoice_lines, invoices, payments
from accountable.products import sample_data as sample_products
from accountable.products.tables import products
from accountable.quotes import sample_data as sample_quotes
from accountable.quotes.tables import quote_lines, quotes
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

# Every table the sample data fills, each before those it points at, so a delete never leaves
# one pointing at nothing: the books and invoices first, then quotes, which hold deals and
# products. The counts start again at QT-0001 and INV-0001. volume.py clears the same.
CLEARED = (
    journal_lines,
    journal_entries,
    payments,
    invoice_lines,
    invoices,
    bills,
    quote_lines,
    quotes,
    number_counters,
    products,
    activities,
    deals,
    contacts,
    organizations,
)

PROBABILITY = {"new": 10, "qualified": 25, "proposal": 50, "negotiation": 75, "won": 100, "lost": 0}


def _between(start: date, end: date, fraction: float) -> date:
    return start + timedelta(days=round((end - start).days * fraction))


def load_sample_data(conn: Connection, today: date | None = None, now: datetime | None = None) -> dict[str, int]:
    for table in CLEARED:
        conn.execute(table.delete())
    today = today or clock.today()
    now = now or clock.now()
    _Loader(conn, today, now).load()
    sample_products.fill(conn, today)
    sample_quotes.fill(conn, today)
    sample_invoices.fill(conn, today)
    sample_bills.fill(conn, today)
    post_opening_balance_again(conn, now)
    return counts(conn)


def post_opening_balance_again(conn: Connection, now: datetime) -> None:
    """The clearing took the books' entries and kept the settings, so the opening balance is
    posted again from them, put down to whoever last saved them (J10, here R125)."""
    saved = conn.execute(select(company_settings).where(company_settings.c.id == 1)).one()
    if saved.opening_balance_cents is not None:
        books_post.opening_balance(
            conn, on=saved.opening_balance_on, cents=saved.opening_balance_cents, user=saved.updated_by, now=now
        )


class _Loader:
    """Fills the tables in a fixed order, so the sample data's ids are the same every time."""

    def __init__(self, conn: Connection, today: date, now: datetime):
        self.conn = conn
        self.today = today
        self.now = now
        self.org_ids: dict[str, int] = {}
        self.org_sites: dict[str, str] = {}
        self.contact_ids: dict[str, int] = {}
        self.first_names: dict[str, str] = {}
        self.deal_ids: dict[str, int] = {}
        self.deal_spans: dict[str, tuple[date, date, str | None]] = {}
        self.positions: Counter[str] = Counter()
        self.became_customer: dict[str, tuple[date, int, str]] = {}

    def load(self) -> None:
        self.add_organizations()
        self.add_contacts()
        self.add_open_deals()
        self.add_closed_deals()
        self.add_became_customer()
        self.add_deal_activities()
        self.add_contact_activities()
        self.add_follow_ups()

    def add_organizations(self) -> None:
        for i, (key, name, industry, website) in enumerate(ORGANIZATIONS):
            created = at(self.today - timedelta(days=420 - i * 9), 15, self.now)
            notes = ORG_NOTES.get(key)
            self.org_ids[key] = insert_one(
                self.conn,
                organizations.insert().values(
                    name=name,
                    name_key=fold(name),
                    website=website,
                    industry=industry,
                    notes=notes,
                    search_text=search_text(name, website, industry, notes),
                    created_at=created,
                    updated_at=created,
                ),
            )
            self.org_sites[key] = website

    def add_contacts(self) -> None:
        for i, (key, name, org_key, title, status) in enumerate(CONTACTS):
            first = name.split()[0]
            self.first_names[key] = first
            domain = self.org_sites[org_key] if org_key else "mail.example"
            email = f"{fold(first)}.{fold(name.split()[-1])}@{domain}"
            phone = f"+1 202 555 {100 + i:04d}"
            created = at(self.today - timedelta(days=380 - i * 6), 16, self.now)
            self.contact_ids[key] = insert_one(
                self.conn,
                contacts.insert().values(
                    name=name,
                    name_key=fold(name),
                    email=email,
                    phone=phone,
                    job_title=title,
                    organization_id=self.org_ids[org_key] if org_key else None,
                    status=status,
                    search_text=search_text(name, email, phone, title),
                    created_at=created,
                    updated_at=created,
                ),
            )

    # Deals, with their stage history

    def add_deal(self, name, org, contact, stage, dollars, created: date, close: date) -> int:
        created_at = at(created, 14, self.now)
        deal_id = insert_one(
            self.conn,
            deals.insert().values(
                name=name,
                name_key=fold(name),
                organization_id=self.org_ids[org],
                main_contact_id=self.contact_ids[contact] if contact else None,
                stage=stage,
                value_cents=dollars * 100,
                probability=PROBABILITY[stage],
                close_date=close,
                position=float(self.positions[stage]),
                search_text=search_text(name),
                created_at=created_at,
                updated_at=created_at,
            ),
        )
        self.positions[stage] += 1
        self.deal_ids[name] = deal_id
        return deal_id

    def add_history(self, deal_id: int, path: list[str], start: date, end: date) -> None:
        steps = len(path) - 1
        for k in range(1, steps + 1):
            when = end if k == steps and path[-1] in ("won", "lost") else _between(start, end, k / (steps + 0.5))
            self.conn.execute(
                activities.insert().values(
                    kind="stage_change",
                    details={"from": path[k - 1], "to": path[k]},
                    deal_id=deal_id,
                    occurred_at=at(when, 17 + k % 3, self.now),
                    created_at=at(when, 17 + k % 3, self.now),
                    updated_at=at(when, 17 + k % 3, self.now),
                )
            )

    def add_open_deals(self) -> None:
        today = self.today
        for d in OPEN_DEALS:
            created = today - timedelta(days=d.created_days_ago)
            deal_id = self.add_deal(
                d.name, d.org, d.contact, d.stage, d.dollars, created, today + timedelta(days=d.close_in_days)
            )
            self.add_history(deal_id, stage_path(d.start, d.stage), created, today - timedelta(days=1))
            self.deal_spans[d.name] = (created, today, d.contact)

    def add_closed_deals(self) -> None:
        for d in CLOSED_DEALS:
            close = closed_date(self.today, d.months_ago, d.day)
            created = close - timedelta(days=d.length_days)
            deal_id = self.add_deal(d.name, d.org, d.contact, d.stage, d.dollars, created, close)
            self.add_history(deal_id, [*stage_path(d.start, d.from_stage), d.stage], created, close)
            self.deal_spans[d.name] = (created, close, d.contact)
            if d.stage == "won" and d.contact:
                earlier = self.became_customer.get(d.contact)
                if earlier is None or close < earlier[0]:
                    self.became_customer[d.contact] = (close, deal_id, d.name)

    def add_became_customer(self) -> None:
        """The "Became a customer" entries, from each customer's first won deal."""
        for contact_key, (when, deal_id, deal_name) in self.became_customer.items():
            moment = at(when, 18, self.now)
            self.conn.execute(
                activities.insert().values(
                    kind="status_change",
                    details={"from": "qualified", "to": "customer", "deal_id": deal_id, "deal_name": deal_name},
                    contact_id=self.contact_ids[contact_key],
                    occurred_at=moment,
                    created_at=moment,
                    updated_at=moment,
                )
            )

    # Notes, calls and emails

    def add_activity(self, kind, text, contact_id, deal_id, occurred: datetime, follow_up=None, done=False) -> None:
        self.conn.execute(
            activities.insert().values(
                kind=kind,
                description=text,
                contact_id=contact_id,
                deal_id=deal_id,
                occurred_at=occurred,
                follow_up_date=follow_up,
                follow_up_done=done,
                created_at=occurred,
                updated_at=occurred,
            )
        )

    def add_deal_activities(self) -> None:
        """Two notes, calls or emails on every deal."""
        for i, (name, (start, end, contact)) in enumerate(self.deal_spans.items()):
            first = self.first_names[contact] if contact else "the team"
            on_contact = contact is not None and name not in OFF_CONTACT_TIMELINE
            for k, (kind, text) in enumerate(DEAL_ACTIVITY_TEMPLATES[i % len(DEAL_ACTIVITY_TEMPLATES)]):
                when = _between(start, end, (k + 1) / 3)
                filled = text.format(deal=name, first=first)
                self.add_activity(
                    kind,
                    filled[0].upper() + filled[1:],
                    self.contact_ids[contact] if contact is not None and on_contact else None,
                    self.deal_ids[name],
                    at(when, 15 + 3 * k, self.now),
                )

    def add_contact_activities(self) -> None:
        """One note, call or email for most contacts."""
        for j, (key, *_rest) in enumerate(CONTACTS):
            if j % 3 == 2:
                continue
            kind, text = CONTACT_ACTIVITY_TEMPLATES[j % len(CONTACT_ACTIVITY_TEMPLATES)]
            days_ago = 3 + (j * 7) % 60
            self.add_activity(
                kind,
                text.format(first=self.first_names[key]),
                self.contact_ids[key],
                None,
                at(self.today - timedelta(days=days_ago), 16, self.now),
            )

    def add_follow_ups(self) -> None:
        for kind, text, deal_name, contact_key, days_ago, follow_in, done in FOLLOW_UPS:
            if deal_name:
                contact = self.deal_spans[deal_name][2]
                contact_id = self.contact_ids[contact] if contact else None
                deal_id = self.deal_ids[deal_name]
            elif contact_key:
                contact_id, deal_id = self.contact_ids[contact_key], None
            else:
                raise ValueError(f"The follow-up {text!r} names neither a deal nor a contact")
            self.add_activity(
                kind,
                text,
                contact_id,
                deal_id,
                at(self.today - timedelta(days=days_ago), 16, self.now),
                follow_up=self.today + timedelta(days=follow_in),
                done=done,
            )


def counts(conn: Connection) -> dict[str, int]:
    def n(table, *where):
        return conn.execute(select(func.count()).select_from(table).where(*where)).scalar_one()

    return {
        "organizations": n(organizations),
        "contacts": n(contacts),
        "deals": n(deals),
        "activities": n(activities, activities.c.kind.in_(("note", "call", "email"))),
        "stage_and_status_changes": n(activities, activities.c.kind.in_(("stage_change", "status_change"))),
        "products": n(products),
        "quotes": n(quotes),
        "invoices": n(invoices),
        "payments": n(payments),
        "bills": n(bills),
        "journal_entries": n(journal_entries),
    }
