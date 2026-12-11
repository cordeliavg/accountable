"""The books' postings (J3 to J8): the core, each event's exact entry, each reversal, what posts nothing,
the same transaction, and who made each change."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from datetime import date

import pytest
from conftest import COURSE_NOW as NOW
from conftest import TEAMMATES
from sqlalchemy import Connection, func, select
from test_books_checks import hold

from accountable import db
from accountable.books import post
from accountable.books.describe import describe
from accountable.books.tables import journal_entries, journal_lines

pytestmark = pytest.mark.usefixtures("courses_day")

ALEX, DANA = TEAMMATES[0], TEAMMATES[1]
TOTAL = 391950  # One annual support plan, $3,600.00, with 8.875% tax.
SUBTOTAL, TAX = 360000, 31950
ON = date(2026, 10, 1)


def journal(conn: Connection | None = None) -> list[dict]:
    """Every entry in the order posted, with its lines as (account, debit, credit), sorted."""
    with nullcontext(conn) if conn is not None else db.reading() as reading:
        found = reading.execute(select(journal_entries).order_by(journal_entries.c.id)).all()
        rows = reading.execute(select(journal_lines).order_by(journal_lines.c.id)).all()
    return [
        {
            **entry._mapping,
            "lines": sorted(
                (line.account, line.debit_cents, line.credit_cents) for line in rows if line.entry_id == entry.id
            ),
        }
        for entry in found
    ]


def since(count: int) -> list[dict]:
    return journal()[count:]


def seen(entries: list[dict]) -> list[tuple]:
    """What each entry is, without its ids: event, kind, date and lines."""
    return [(entry["event"], entry["kind"], entry["entry_date"], entry["lines"]) for entry in entries]


def balanced(*pairs: tuple[str, int, int]) -> list[tuple[str, int, int]]:
    return sorted(pairs)


def swapped(lines: list[tuple[str, int, int]]) -> list[tuple[str, int, int]]:
    return sorted((account, credit, debit) for account, debit, credit in lines)


# The core


@pytest.fixture
def conn(database):
    with db.writing() as connection:
        yield connection


def entry_for(**values):
    return {"on": ON, "source": post.bill_source(7), "event": "bill_added", "user": None, "now": NOW, **values}


def test_a_balanced_entry_is_written_with_its_lines(conn):
    lines = [post.Line("expense_other", debit_cents=500), post.Line("payable", credit_cents=500)]
    entry_id = post.post(conn, **entry_for(lines=lines))
    [only] = journal(conn)
    assert (only["id"], only["entry_date"], only["kind"], only["source_id"], only["link"]) == (
        entry_id,
        ON,
        "bill",
        7,
        "/bills/7",
    )
    assert only["lines"] == balanced(("expense_other", 500, 0), ("payable", 0, 500))


def test_a_line_of_zero_is_left_out(conn):
    lines = [
        post.Line("receivable", debit_cents=100),
        post.Line("revenue", credit_cents=100),
        post.Line("tax_payable", credit_cents=0),
    ]
    post.post(conn, **entry_for(lines=lines))
    assert [account for account, _, _ in journal(conn)[0]["lines"]] == ["receivable", "revenue"]


def test_an_entry_with_no_money_in_it_is_not_posted(conn):
    assert post.post(conn, **entry_for(lines=[post.Line("cash"), post.Line("owners_equity")])) is None
    assert journal(conn) == []


def test_an_entry_that_does_not_balance_is_refused_and_writes_nothing(conn):
    lines = [post.Line("cash", debit_cents=100), post.Line("owners_equity", credit_cents=99)]
    with pytest.raises(post.Unbalanced):
        post.post(conn, **entry_for(lines=lines))
    assert journal(conn) == []


def test_a_reversal_cancels_the_entry_exactly_on_the_same_date(conn):
    lines = [post.Line("expense_travel", debit_cents=700), post.Line("payable", credit_cents=700)]
    first = post.post(conn, **entry_for(lines=lines, on=date(2026, 3, 9)))
    reversal = post.reverse(conn, source=post.bill_source(7), event="bill_deleted", user=None, now=NOW)
    original, undone = journal(conn)
    assert (original["id"], undone["id"], undone["reverses_id"]) == (first, reversal, first)
    assert undone["entry_date"] == date(2026, 3, 9)
    assert (undone["kind"], undone["source_id"], undone["link"], undone["event"]) == (
        "bill",
        7,
        "/bills/7",
        "bill_deleted",
    )
    assert undone["lines"] == swapped(original["lines"])


def test_an_entry_is_reversed_once_and_a_reversal_is_never_reversed(conn):
    lines = [post.Line("expense_travel", debit_cents=700), post.Line("payable", credit_cents=700)]
    post.post(conn, **entry_for(lines=lines))
    post.reverse(conn, source=post.bill_source(7), event="bill_deleted", user=None, now=NOW)
    assert post.reverse(conn, source=post.bill_source(7), event="bill_deleted", user=None, now=NOW) is None
    assert len(journal(conn)) == 2


def test_nothing_is_reversed_when_the_source_has_no_entry(conn):
    assert post.reverse(conn, source=post.bill_source(99), event="bill_deleted", user=None, now=NOW) is None


# Each event's exact entry


def test_an_issued_invoices_three_lines(billing):
    invoice = billing.issued(billing.line("Annual support plan"), on=date(2026, 10, 20))
    [entry] = journal()
    assert (entry["event"], entry["kind"], entry["source_id"], entry["entry_date"]) == (
        "invoice_issued",
        "invoice",
        invoice["id"],
        date(2026, 10, 20),
    )
    assert entry["link"] == f"/invoices/{invoice['id']}"
    assert entry["created_by"] == ALEX.id
    assert entry["lines"] == balanced(("receivable", TOTAL, 0), ("revenue", 0, SUBTOTAL), ("tax_payable", 0, TAX))


def test_an_untaxed_invoice_has_two_lines(billing):
    billing.api.patch("/api/company", json={"tax_rate": "0"})
    billing.issued(billing.line("Annual support plan"))
    assert journal()[0]["lines"] == balanced(("receivable", SUBTOTAL, 0), ("revenue", 0, SUBTOTAL))


def test_a_payment_debits_cash_and_credits_receivable_and_opens_its_invoice(billing):
    invoice = billing.issued(billing.line("Annual support plan"), on=ON)
    paid = billing.pay(invoice, 150000, on=date(2026, 10, 12))["payments"][0]
    entry = journal()[1]
    assert (entry["event"], entry["kind"], entry["source_id"], entry["entry_date"]) == (
        "payment_recorded",
        "payment",
        paid["id"],
        date(2026, 10, 12),
    )
    assert entry["link"] == f"/invoices/{invoice['id']}"
    assert entry["lines"] == balanced(("cash", 150000, 0), ("receivable", 0, 150000))


def bill(supplier: int, **values) -> dict:
    return {
        "organization_id": supplier,
        "bill_number": "B-1",
        "bill_date": "2026-10-01",
        "amount_cents": 124000,
        "tax_cents": 11005,
        "category": "software",
        **values,
    }


def add_bill(billing, **values) -> int:
    reply = billing.api.post("/api/bills", json=bill(billing.organization, **values))
    assert reply.status_code == 201, reply.text
    return reply.json()["id"]


def opening(billing, cents: int | None, on: str | None = "2026-01-01"):
    reply = billing.api.patch("/api/company", json={"opening_balance_cents": cents, "opening_balance_on": on})
    assert reply.status_code == 200, reply.text


def test_the_opening_balance_debits_cash_and_credits_owners_equity(billing):
    opening(billing, 500000)
    [entry] = journal()
    assert (entry["event"], entry["kind"], entry["source_id"], entry["link"], entry["entry_date"]) == (
        "opening_balance_set",
        "opening_balance",
        1,
        "/settings",
        date(2026, 1, 1),
    )
    assert entry["created_by"] == ALEX.id
    assert entry["lines"] == balanced(("cash", 500000, 0), ("owners_equity", 0, 500000))


def test_an_overdrawn_opening_balance_swaps_the_sides(billing):
    opening(billing, -120000)
    assert journal()[0]["lines"] == balanced(("cash", 0, 120000), ("owners_equity", 120000, 0))


def test_an_opening_balance_of_zero_posts_no_entry(billing):
    opening(billing, 0)
    assert journal() == []


# Reversals through the routes


def test_voiding_an_invoice_reverses_its_issue_entry_on_the_issue_date(billing):
    invoice = billing.issued(billing.line("Annual support plan"), on=date(2026, 10, 20))
    assert billing.api.post(f"/api/invoices/{invoice['id']}/void", json={}).status_code == 200
    issued, voided = journal()
    assert (voided["event"], voided["entry_date"], voided["reverses_id"]) == (
        "invoice_voided",
        date(2026, 10, 20),
        issued["id"],
    )
    assert voided["lines"] == swapped(issued["lines"])


def test_deleting_a_payment_reverses_its_entry(billing):
    invoice = billing.issued(billing.line("Annual support plan"), on=ON)
    paid = billing.pay(invoice, 150000, on=date(2026, 10, 12))["payments"][0]
    assert billing.api.delete(f"/api/invoices/{invoice['id']}/payments/{paid['id']}").status_code == 200
    _, payment, reversal = journal()
    assert (reversal["event"], reversal["entry_date"], reversal["reverses_id"]) == (
        "payment_deleted",
        date(2026, 10, 12),
        payment["id"],
    )
    assert reversal["lines"] == swapped(payment["lines"])


EXPENSE = ("expense_software", 135005, 0)
PAYABLE = ("payable", 0, 135005)
PAID = [("cash", 0, 135005), ("payable", 135005, 0)]


def the_bill_entry(total: int, category: str = "software", on: date = ON) -> list:
    return [(f"expense_{category}", total, 0), ("payable", 0, total)]


def test_changing_the_opening_balances_amount_or_date_reverses_it_and_posts_the_new_one(billing):
    opening(billing, 500000)
    opening(billing, 750000)
    opening(billing, 750000, "2026-02-01")
    entries = journal()
    assert [entry["event"] for entry in entries] == ["opening_balance_set"] + ["opening_balance_changed"] * 4
    assert entries[1]["reverses_id"] == entries[0]["id"]
    assert (entries[2]["entry_date"], entries[2]["lines"]) == (
        date(2026, 1, 1),
        sorted([("cash", 750000, 0), ("owners_equity", 0, 750000)]),
    )
    assert entries[4]["entry_date"] == date(2026, 2, 1)


def test_clearing_the_opening_balance_reverses_it(billing):
    opening(billing, 500000)
    opening(billing, None, None)
    first, cleared = journal()
    assert (cleared["event"], cleared["reverses_id"], cleared["lines"]) == (
        "opening_balance_cleared",
        first["id"],
        swapped(first["lines"]),
    )


# What posts nothing


def test_a_draft_a_deleted_draft_and_a_quote_post_nothing(billing, open_deal):
    draft = billing.draft()
    assert (
        billing.api.patch(f"/api/invoices/{draft['id']}", json={"lines": [billing.line("Pro license")]}).status_code
        == 200
    )
    assert billing.api.delete(f"/api/invoices/{draft['id']}").status_code == 204
    quote = billing.api.post("/api/quotes", json={"deal_id": open_deal})
    assert quote.status_code == 201, quote.text
    assert journal() == []


def test_a_settings_save_that_leaves_the_opening_balance_posts_nothing(billing):
    opening(billing, 500000)
    start = len(journal())
    assert (
        billing.api.patch("/api/company", json={"company_name": "Renamed", "opening_balance_cents": 500000}).status_code
        == 200
    )
    assert since(start) == []


# The same transaction


def count(table) -> int:
    with db.reading() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def test_an_issue_that_cannot_post_leaves_the_invoice_a_draft(billing):
    from accountable.invoices.tables import invoices

    draft = billing.draft()
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(post, "_write", lambda *_a, **_k: (_ for _ in ()).throw(RuntimeError("down")))
        with pytest.raises(RuntimeError):
            billing.api.post(f"/api/invoices/{draft['id']}/issue", json={"lines": [billing.line("Pro license")]})
    with db.reading() as conn:
        assert conn.execute(select(invoices.c.status, invoices.c.number)).one() == ("draft", None)
    assert journal() == []


def test_a_payment_a_void_and_a_delete_that_cannot_post_change_nothing(billing):
    from accountable.invoices.tables import invoices, payments

    invoice = billing.issued(billing.line("Annual support plan"), on=ON)
    paid = billing.pay(invoice, 150000, on=ON)["payments"][0]
    other = billing.issued(billing.line("Pro license"), on=ON)
    entries = len(journal())
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(post, "_write", lambda *_a, **_k: (_ for _ in ()).throw(RuntimeError("down")))
        with pytest.raises(RuntimeError):
            billing.pay(invoice, 100, on=ON)
        with pytest.raises(RuntimeError):
            billing.api.delete(f"/api/invoices/{invoice['id']}/payments/{paid['id']}")
        with pytest.raises(RuntimeError):
            billing.api.post(f"/api/invoices/{other['id']}/void", json={})
    assert count(payments) == 1
    with db.reading() as conn:
        assert {row.status for row in conn.execute(select(invoices.c.status))} == {"issued"}
    assert len(journal()) == entries


def test_a_settings_save_that_cannot_post_leaves_the_settings_alone(billing):
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(post, "_write", lambda *_a, **_k: (_ for _ in ()).throw(RuntimeError("down")))
        with pytest.raises(RuntimeError):
            opening(billing, 500000)
    assert billing.api.get("/api/company").json()["opening_balance_cents"] is None
    assert journal() == []


def test_twenty_payments_at_once_keep_the_checks(billing):
    invoice = billing.issued(billing.line("Annual support plan"), on=ON)

    def pay(number: int):
        return billing.api.post(
            f"/api/invoices/{invoice['id']}/payments",
            json={"paid_on": "2026-10-10", "amount_cents": 1000, "method": "card"},
        ).status_code

    with ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(pay, range(20)))
    assert codes == [201] * 20
    hold()


# Who made each change


@pytest.mark.parametrize("method", ["post", "patch", "put", "delete"])
@pytest.mark.parametrize("path", ["balances", "months", "entries"])
def test_the_books_have_no_route_that_writes(api, method, path):
    assert getattr(api, method)(f"/api/books/{path}", **({} if method == "delete" else {"json": {}})).status_code == 405


# The wording (J4)

WORDS = [
    ("invoice_issued", "INV-0007", None, "Invoice INV-0007 issued"),
    ("payment_recorded", "INV-0007", None, "Payment received on INV-0007"),
    ("bill_added", "4417", "Northwind Software", "Bill 4417 from Northwind Software"),
    ("bill_added", "4417", None, "Bill 4417"),
    ("bill_paid", "4417", None, "Bill 4417 paid"),
    ("opening_balance_set", None, None, "Opening balance set"),
    ("invoice_voided", "INV-0007", None, "Invoice INV-0007 voided"),
    ("payment_deleted", "INV-0007", None, "Payment deleted from INV-0007"),
    ("bill_changed", "4417", None, "Bill 4417 changed"),
    ("bill_unpaid", "4417", None, "Bill 4417 marked unpaid"),
    ("bill_deleted", "4417", None, "Bill 4417 deleted"),
    ("opening_balance_changed", None, None, "Opening balance changed"),
    ("opening_balance_cleared", None, None, "Opening balance cleared"),
    ("invoice_issued", None, None, "Invoice issued"),
    ("bill_deleted", None, None, "Bill deleted"),
]


@pytest.mark.parametrize(("event", "document", "supplier", "sentence"), WORDS)
def test_each_events_sentence_with_and_without_a_document(event, document, supplier, sentence):
    assert describe(event, document, supplier) == sentence


def test_every_event_has_words_with_and_without_a_document():
    from accountable.books import describe as module

    assert set(module._WITH_DOCUMENT) == set(module._WITHOUT_DOCUMENT)


def test_each_helpers_entry_carries_its_description_and_document(conn):
    post.invoice_issued(
        conn,
        invoice_id=1,
        on=ON,
        subtotal_cents=SUBTOTAL,
        tax_cents=TAX,
        total_cents=TOTAL,
        number="INV-0007",
        user=None,
        now=NOW,
    )
    post.payment_recorded(conn, payment_id=1, invoice_id=1, on=ON, cents=1000, number="INV-0007", user=None, now=NOW)
    post.bill_added(
        conn,
        bill_id=1,
        on=ON,
        total_cents=500,
        category="travel",
        bill_number="4417",
        supplier="Northwind Software",
        user=None,
        now=NOW,
    )
    post.bill_paid(conn, bill_id=1, on=ON, total_cents=500, bill_number="4417", user=None, now=NOW)
    post.opening_balance(conn, on=ON, cents=100, user=None, now=NOW)
    found = [(entry["description"], entry["document"]) for entry in journal(conn)]
    assert found == [
        ("Invoice INV-0007 issued", "INV-0007"),
        ("Payment received on INV-0007", "INV-0007"),
        ("Bill 4417 from Northwind Software", "4417"),
        ("Bill 4417 paid", "4417"),
        ("Opening balance set", None),
    ]


def test_a_reversal_copies_the_document_and_has_its_own_events_wording(conn):
    post.bill_added(
        conn,
        bill_id=1,
        on=ON,
        total_cents=500,
        category="travel",
        bill_number="4417",
        supplier=None,
        user=None,
        now=NOW,
    )
    post.reverse(conn, source=post.bill_source(1), event="bill_deleted", user=None, now=NOW)
    original, reversal = journal(conn)
    assert (reversal["document"], reversal["description"]) == ("4417", "Bill 4417 deleted")
    assert original["description"] == "Bill 4417"


def test_a_reposted_bill_entry_takes_the_new_number_and_matches_its_reversal(conn):
    post.bill_added(
        conn, bill_id=1, on=ON, total_cents=500, category="travel", bill_number="4417", supplier="X", user=None, now=NOW
    )
    post.reverse(conn, source=post.bill_source(1), event="bill_changed", user=None, now=NOW)
    post.bill_added(
        conn,
        bill_id=1,
        on=ON,
        total_cents=600,
        category="travel",
        bill_number="4418",
        supplier=None,
        user=None,
        now=NOW,
        event="bill_changed",
    )
    _, reversal, repost = journal(conn)
    assert (reversal["description"], repost["description"]) == ("Bill 4417 changed", "Bill 4418 changed")
    assert repost["document"] == "4418"
