"""The books' read tools (R59): the price list, quotes, invoices, bills, the reports, the Journal
and the company, each read through the route its screen uses (R58). They only read: no tool
here, or anywhere in the Copilot, changes the books (R61).

Adapted from the course's Copilot (`lookups.py` on `week2day5-end`): the same routes, arguments
and narrowing, shaped as this app's tools are (`tools.py`): a step label the app writes, amounts
as US dollars and dates as the app writes them (R40), 25 rows a page with the full total, and a
`ref` on each record with a page of its own, for "Based on" (R60).

The books' list routes have no status or category filter, so the tools narrow the route's own
list, worked out from the person's today as the screens do (R56): a sent quote past its
valid-until date shows as Expired (R86), an unpaid bill past its due date as Overdue (R136).
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Any

import httpx

from accountable import clock
from accountable.copilot.formats import day, money
from accountable.copilot.tools import (
    DATE,
    ID,
    PAGE,
    PAGE_SIZE,
    STRING,
    WRONG_KIND,
    WRONG_KIND_ERROR,
    BadArguments,
    Outcome,
    _object,
    api_error,
    chosen,
    named,
    page_of,
    record_id,
    subject_of,
)

# The app's own choices, written as its screens write them. The tests check they agree with the areas that own them.
QUOTE_SHOWN = {"draft": "Draft", "sent": "Sent", "expired": "Expired", "accepted": "Accepted", "declined": "Declined"}
INVOICE_SHOWN = {
    "draft": "Draft",
    "issued": "Issued",
    "part_paid": "Part paid",
    "overdue": "Overdue",
    "paid": "Paid",
    "void": "Void",
}
BILL_SHOWN = {"unpaid": "Unpaid", "overdue": "Overdue", "paid": "Paid"}
CATEGORIES = {
    "software": "Software",
    "contractors": "Contractors",
    "travel": "Travel",
    "office": "Office",
    "marketing": "Marketing",
    "other": "Other",
}
ACCOUNTS = {
    "cash": "Cash",
    "receivable": "Receivable",
    "payable": "Payable",
    "tax_payable": "Tax payable",
    "owners_equity": "Owner's equity",
    "revenue": "Revenue",
    **{f"expense_{key}": name for key, name in CATEGORIES.items()},
}
LATENESS = {
    "not_due": "Not yet due",
    "1_30": "1 to 30 days",
    "31_60": "31 to 60 days",
    "61_90": "61 to 90 days",
    "over_90": "Over 90 days",
}
PERIODS = ("month", "quarter", "year")
VIEWS = ("customers", "suppliers")
MONTH_NAMES = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

Answers = list[Any]


@dataclass(frozen=True)
class BookTool:
    """A read tool like `tools.ReadTool`, whose request can read more than one route, and whose
    shape gets the arguments too, since it narrows and pages what the route gives (R59)."""

    name: str
    description: str
    parameters: dict[str, Any]
    subject: Callable[[dict[str, Any]], str]
    request: Callable[[dict[str, Any]], list[tuple[str, dict[str, Any]]]]
    shape: Callable[[Answers, dict[str, Any]], tuple[dict[str, Any], str]]

    def schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {"name": self.name, "description": self.description, "parameters": self.parameters},
        }

    async def run(self, api: httpx.AsyncClient, args: dict[str, Any]) -> Outcome:
        subject = subject_of(self, args)
        try:
            requests = self.request(args)
            answers = []
            for path, params in requests:
                response = await api.get(path, params=params)
                if response.status_code >= 400:
                    return Outcome(f"Couldn't look up {subject}", api_error(response), ok=False)
                answers.append(response.json())
            content, found = self.shape(answers, args)
        except BadArguments as error:
            return Outcome(f"Couldn't look up {subject}", {"error": str(error)}, ok=False)
        except WRONG_KIND:
            return Outcome(f"Couldn't look up {subject}", {"error": WRONG_KIND_ERROR}, ok=False)
        return Outcome(f"Looked up {subject}: {found}", content, ok=True)


# Arguments


def one_of(args: dict[str, Any], name: str, allowed: Any) -> str | None:
    """An argument that must be one of the allowed values, or None when it isn't given."""
    value = args.get(name)
    if value is None or value == "":
        return None
    if value not in allowed:
        raise BadArguments(f"{name} must be one of: {', '.join(allowed)}")
    return str(value)


def page_number(args: dict[str, Any]) -> int:
    value = args.get("page")
    if value is None or value == "":
        return 1
    if isinstance(value, bool) or not isinstance(value, int | str) or not str(value).isdigit() or int(value) < 1:
        raise BadArguments("page must be a whole number from 1")
    return int(value)


def checked(args: dict[str, Any], *names: str) -> dict[str, Any]:
    """The record ids a route narrows by itself, checked, as the API takes them."""
    return {name: record_id(args, name) for name in names if args.get(name) not in (None, "")}


# Writing figures


def dollars(cents: int | str | None) -> str:
    """Cents as dollars. The reports give their sums as strings of digits, exact past 2^53."""
    return money(None if cents is None else int(cents))


def margin(tenths: int | None) -> str:
    """Tenths of a percent, as Profit and loss writes them: "23.4%"."""
    if tenths is None:
        return "–"
    sign = "-" if tenths < 0 else ""
    return f"{sign}{abs(tenths) // 10}.{abs(tenths) % 10}%"


def change(found: dict[str, Any]) -> str:
    """A change as Profit and loss writes it: "+12%", "-8%", "+2.1 pts", "New" or a dash."""
    kind, value = found.get("kind"), found.get("value")
    if kind == "new":
        return "New"
    if kind == "none" or value is None:
        return "–"
    size = abs(value)
    text = f"{size}%" if kind == "percent" else f"{size // 10}.{size % 10} pts"
    return f"+{text}" if value > 0 else f"-{text}" if value < 0 else text


def month_name(key: str) -> str:
    """ "2026-11" as "Nov 2026"."""
    year, month = key.split("-")
    return f"{MONTH_NAMES[int(month) - 1]} {year}"


def link(kind: str, record_id: Any, name: Any) -> dict[str, Any] | None:
    """A record the model can mark, with its ref (R60)."""
    if record_id is None or not isinstance(name, str):
        return None
    return {"ref": f"{kind}:{record_id}", "name": name}


def paged(items: list[Any], args: dict[str, Any], row: Callable[[Any], dict[str, Any]]) -> tuple[dict[str, Any], str]:
    """A list the tool narrowed, as `page_of` gives a route's page: 25 rows and the full total."""
    page = page_number(args)
    first = (page - 1) * PAGE_SIZE
    answer = {"total": len(items), "page": page, "page_size": PAGE_SIZE}
    return page_of(answer, [row(item) for item in items[first : first + PAGE_SIZE]])


def holds(text: str | None, part: str | None) -> bool:
    """Whether the text holds the part, ignoring case in any language, as the app's searches do."""
    return not part or (text is not None and part.casefold() in text.casefold())


# Products


def product_row(product: dict[str, Any]) -> dict[str, Any]:
    return {
        "ref": f"product:{product['id']}",
        "name": product["name"],
        "unit_price": money(product["unit_price_cents"]),
        "description": product.get("description"),
        "archived": not product["active"],
    }


def _products_subject(args: dict[str, Any]) -> str:
    subject = "products, archived ones too" if args.get("include_archived") else "products"
    return f'{subject} matching "{args["q"]}"' if args.get("q") else subject


def _products_shape(answers: Answers, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    found = [
        product
        for product in answers[0]
        if (product["active"] or args.get("include_archived")) and holds(product["name"], args.get("q"))
    ]
    return paged(found, args, product_row)


# Quotes


def quote_shows_as(quote: dict[str, Any], today: date) -> str:
    """As the screens show it (R86): a sent quote is Expired from the day after its valid-until date."""
    if quote["status"] == "sent" and quote["valid_until"] < today.isoformat():
        return "expired"
    return quote["status"]


def quote_row(quote: dict[str, Any]) -> dict[str, Any]:
    return {
        "ref": f"quote:{quote['id']}",
        "name": quote["number"] or "Draft quote",
        "shows_as": QUOTE_SHOWN[quote_shows_as(quote, clock.today())],
        "deal": link("deal", quote["deal_id"], quote.get("deal_name")),
        "organization": link("organization", quote.get("organization_id"), quote.get("organization_name")),
        "quote_date": day(quote["quote_date"]),
        "valid_until": day(quote["valid_until"]),
        "subtotal": money(quote["subtotal_cents"]),
        "tax": money(quote["tax_cents"]),
        "total": money(quote["total_cents"]),
    }


def line_row(line: dict[str, Any]) -> dict[str, Any]:
    return {
        "product": line["name"],
        "description": line.get("description"),
        "quantity": line["quantity"],
        "unit_price": money(line["unit_price_cents"]),
        "amount": money(line["amount_cents"]),
    }


def _quotes_subject(args: dict[str, Any]) -> str:
    status = args.get("status")
    subject = f"{QUOTE_SHOWN.get(status, status)} quotes" if status else "quotes"
    if args.get("deal_id"):
        subject += f" on deal {args['deal_id']}"
    if args.get("organization_id"):
        subject += f" for organization {args['organization_id']}"
    return subject


def _quotes_request(args: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    one_of(args, "status", QUOTE_SHOWN)
    return [("/api/quotes", checked(args, "deal_id", "organization_id"))]


def _quotes_shape(answers: Answers, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    status, today = args.get("status"), clock.today()
    found = [quote for quote in answers[0] if status in (None, "", quote_shows_as(quote, today))]
    return paged(found, args, quote_row)


def _quote_shape(answers: Answers, _args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    quote = answers[0]
    deal = quote.get("deal") or {}
    prepared_for = quote.get("prepared_for") or {}
    row = quote_row(
        {
            **quote,
            "deal_id": deal.get("id"),
            "deal_name": deal.get("name"),
            "organization_name": prepared_for.get("organization"),
        }
    )
    row["organization"] = prepared_for.get("organization")
    content = {
        "quote": {
            **row,
            "prepared_for": prepared_for,
            "tax_rate": f"{quote.get('tax_label')} {quote.get('tax_rate')}%",
            "sent_on": day(quote["sent_on"]) if quote.get("sent_on") else None,
            "decided_on": day(quote["decided_on"]) if quote.get("decided_on") else None,
        },
        "lines": [line_row(line) for line in quote.get("lines", [])],
    }
    return content, row["name"]


# Invoices


def invoice_row(invoice: dict[str, Any]) -> dict[str, Any]:
    deal, organization = invoice.get("deal") or {}, invoice.get("organization") or {}
    return {
        "ref": f"invoice:{invoice['id']}",
        "name": invoice["number"] or "Draft invoice",
        "shows_as": INVOICE_SHOWN[invoice["shows_as"]],
        "deal": link("deal", deal.get("id"), deal.get("name")),
        "organization": link("organization", organization.get("id"), organization.get("name")),
        "issue_date": day(invoice["issue_date"]) if invoice.get("issue_date") else None,
        "due_date": day(invoice["due_date"]) if invoice.get("due_date") else None,
        "total": money(invoice["total_cents"]),
        "owed": money(invoice["owed_cents"]),
    }


def payment_row(payment: dict[str, Any]) -> dict[str, Any]:
    return {
        "paid_on": day(payment["paid_on"]),
        "amount": money(payment["amount_cents"]),
        "method": payment.get("method"),
        "reference": payment.get("reference"),
    }


def _invoices_subject(args: dict[str, Any]) -> str:
    shown = args.get("shows_as")
    subject = f"{INVOICE_SHOWN.get(shown, shown).lower()} invoices" if shown else "invoices"
    if args.get("deal_id"):
        subject += f" on deal {args['deal_id']}"
    if args.get("organization_id"):
        subject += f" for organization {args['organization_id']}"
    return subject


def _invoices_request(args: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    one_of(args, "shows_as", INVOICE_SHOWN)
    return [("/api/invoices", checked(args, "deal_id", "organization_id"))]


def _invoices_shape(answers: Answers, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    shown = args.get("shows_as")
    found = [invoice for invoice in answers[0] if shown in (None, "", invoice["shows_as"])]
    return paged(found, args, invoice_row)


def _invoice_shape(answers: Answers, _args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    invoice = answers[0]
    row = invoice_row(invoice)
    quote = invoice.get("quote") or {}
    content = {
        "invoice": {
            **row,
            "bill_to": invoice.get("bill_to"),
            "from_quote": link("quote", quote.get("id"), quote.get("number")),
            "subtotal": money(invoice["subtotal_cents"]),
            "tax": money(invoice["tax_cents"]),
            "tax_rate": f"{invoice.get('tax_label')} {invoice.get('tax_rate')}%",
            "paid": money(invoice["paid_cents"]),
            "days_late": invoice.get("days_late"),
        },
        "lines": [line_row(line) for line in invoice.get("lines", [])],
        "payments": [payment_row(payment) for payment in invoice.get("payments", [])],
    }
    return content, row["name"]


# Bills


def bill_state(bill: dict[str, Any], today: date) -> str:
    """Unpaid until marked paid, and Overdue once its due date is before today (R136)."""
    if bill.get("paid_on"):
        return "paid"
    return "overdue" if bill["due_date"] < today.isoformat() else "unpaid"


def bill_row(bill: dict[str, Any]) -> dict[str, Any]:
    supplier = bill.get("organization") or {}
    return {
        "ref": f"bill:{bill['id']}",
        "name": f"Bill {bill['bill_number']}",
        "supplier": link("organization", supplier.get("id"), supplier.get("name")),
        "shows_as": BILL_SHOWN[bill_state(bill, clock.today())],
        "category": CATEGORIES.get(bill["category"], bill["category"]),
        "bill_date": day(bill["bill_date"]),
        "due_date": day(bill["due_date"]),
        "paid_on": day(bill["paid_on"]) if bill.get("paid_on") else None,
        "amount": money(bill["amount_cents"]),
        "tax": money(bill["tax_cents"]),
        "total": money(bill["total_cents"]),
        "notes": bill.get("notes"),
    }


def _bills_subject(args: dict[str, Any]) -> str:
    state = args.get("state")
    subject = f"{BILL_SHOWN.get(state, state).lower()} bills" if state else "bills"
    if args.get("category"):
        subject += f" in {CATEGORIES.get(args['category'], args['category'])}"
    if args.get("organization_id"):
        subject += f" from organization {args['organization_id']}"
    return subject


def _bills_request(args: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    one_of(args, "state", BILL_SHOWN)
    one_of(args, "category", CATEGORIES)
    return [("/api/bills", checked(args, "organization_id"))]


def _bill_fits(bill: dict[str, Any], args: dict[str, Any], today: date) -> bool:
    state = bill_state(bill, today)
    wanted = args.get("state")
    # Unpaid takes the overdue bills too, as an unpaid bill is unpaid whether or not it's late (R136).
    fits_state = not wanted or wanted == state or (wanted == "unpaid" and state == "overdue")
    return fits_state and args.get("category") in (None, "", bill["category"])


def _bills_shape(answers: Answers, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    today = clock.today()
    return paged([bill for bill in answers[0] if _bill_fits(bill, args, today)], args, bill_row)


# Profit and loss, the Balance sheet and Aged balances


def figures(found: dict[str, Any]) -> dict[str, Any]:
    return {
        "revenue": dollars(found["revenue_cents"]),
        "expenses": dollars(found["expenses_cents"]),
        "expenses_by_category": {item["name"]: dollars(item["cents"]) for item in found["categories"]},
        "profit": dollars(found["profit_cents"]),
        "margin": margin(found.get("margin_tenths")),
    }


def _profit_and_loss_subject(args: dict[str, Any]) -> str:
    period = args.get("period") or "month"
    return (
        f"profit and loss for the {period} holding {day(args['on'])}"
        if args.get("on")
        else f"profit and loss for this {period}"
    )


def _profit_and_loss_request(args: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    period = one_of(args, "period", PERIODS) or "month"
    return [("/api/books/profit-and-loss", {"period": period, **chosen(args, ("on",))})]


def _profit_and_loss_shape(answers: Answers, _args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    report = answers[0]
    period, previous = report["period"], report.get("previous")
    changes = period["changes"]
    content = {
        "period": period["label"],
        "from": day(period["first"]),
        "to": day(period["last"]),
        "still_running": bool(period.get("current")),
        **figures(period),
        "change_from_previous_period": {
            "revenue": change(changes["revenue"]),
            "expenses": change(changes["expenses"]),
            "expenses_by_category": {
                item["name"]: change(moved) for item, moved in zip(period["categories"], changes["categories"])
            },
            "profit": change(changes["profit"]),
            "margin": change(changes["margin"]),
        },
        "previous_period": {"period": previous["label"], **figures(previous)} if previous else None,
    }
    return content, period["label"]


def _on_subject(name: str) -> Callable[[dict[str, Any]], str]:
    return lambda args: f"{name} on {day(args['on'])}" if args.get("on") else f"{name} for today"


def _balance_sheet_shape(answers: Answers, _args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    sheet = answers[0]
    balances = {account["key"]: int(account["balance_cents"]) for account in sheet["accounts"]}
    expenses = sum(cents for key, cents in balances.items() if key.startswith("expense_"))
    profit = balances.get("revenue", 0) - expenses
    owns = ("cash", "receivable")
    owes = ("payable", "tax_payable", "owners_equity")
    content = {
        "on": day(sheet["on"]),
        "what_the_business_owns": {ACCOUNTS[key]: money(balances.get(key, 0)) for key in owns},
        "total_owned": money(sum(balances.get(key, 0) for key in owns)),
        "what_it_owes_and_the_owners_share": {
            **{ACCOUNTS[key]: money(balances.get(key, 0)) for key in owes},
            "Profit to date": money(profit),
        },
        "total_owed_and_owners": money(sum(balances.get(key, 0) for key in owes) + profit),
        "every_account": {ACCOUNTS.get(key, key): money(cents) for key, cents in balances.items()},
    }
    return content, content["on"]


def _aged_balances_subject(args: dict[str, Any]) -> str:
    view = args.get("view") or "customers"
    return _on_subject(f"aged balances for {view}")(args)


def _aged_balances_request(args: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    view = one_of(args, "view", VIEWS)
    if view is None:
        raise BadArguments("view must be one of: customers, suppliers")
    return [(f"/api/aged-balances/{view}", chosen(args, ("on",)))]


def parts(found: list[dict[str, Any]]) -> dict[str, str]:
    return {LATENESS.get(part["key"], part["key"]): dollars(part["cents"]) for part in found}


def _aged_item(view: str) -> Callable[[dict[str, Any]], dict[str, Any]]:
    def item(found: dict[str, Any]) -> dict[str, Any]:
        record = (
            link("invoice", found["id"], found["number"])
            if view == "customers"
            else link("bill", found["id"], f"Bill {found['number']}")
        )
        return {
            **(record or {}),
            "due": day(found["due_on"]),
            "days_past_due": found["days_past_due"],
            "owed": dollars(found["cents"]),
        }

    return item


def _aged_balances_shape(answers: Answers, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    report, view = answers[0], args.get("view") or "customers"
    item = _aged_item(view)
    rows = [
        {
            **(link("organization", row["id"], row["name"]) or {}),
            "owed": dollars(row["total_cents"]),
            "by_days_past_due": parts(row["parts"]),
            "oldest_days_past_due": row.get("oldest_days_past_due"),
            "open_items": [item(found) for found in row["items"][:PAGE_SIZE]],
        }
        for row in report["rows"]
    ]
    content = {
        "view": "what customers owe us" if view == "customers" else "what we owe suppliers",
        "on": day(report["on"]),
        "total": dollars(report["totals"]["total_cents"]),
        "by_days_past_due": parts(report["totals"]["parts"]),
        "organizations": rows[:PAGE_SIZE],
        "organizations_in_all": len(rows),
    }
    count = len(rows)
    return content, f"{count} organization" if count == 1 else f"{count} organizations"


# The cash flow and the Money section


def _cash_flow_subject(args: dict[str, Any]) -> str:
    month = args.get("month")
    if month and isinstance(month, str) and len(month) == 7 and month[4] == "-" and month[5:].isdigit():
        return f"what's expected in {month_name(month)}"
    return f"what's expected in {month}" if month else "the cash flow"


def _cash_flow_request(args: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    if args.get("month"):
        # The invoices too, for what each expected invoice shows as (R60).
        return [("/api/cash-flow/expected", {"month": args["month"]}), ("/api/invoices", {})]
    return [("/api/cash-flow", {})]


def _expected_group(group: dict[str, Any], kind: str, shown: dict[int, str]) -> dict[str, Any]:
    """Each item linked, with what its record's muted line needs: an invoice's organization and what
    it shows as, a bill's supplier and whether it's overdue (R60, R136)."""
    today = clock.today().isoformat()

    def row(item: dict[str, Any]) -> dict[str, Any]:
        found = {
            "organization": item.get("organization"),
            "due": day(item["due_on"]),
            "expected": day(item["expected_on"]),
            "amount": dollars(item["cents"]),
        }
        if kind == "invoice":
            found["shows_as"] = shown.get(item["id"])
        if kind == "bill":
            supplier = found.pop("organization")
            found["supplier"] = supplier
            found["shows_as"] = BILL_SHOWN["overdue" if item["due_on"] < today else "unpaid"]
        name = f"Bill {item['name']}" if kind == "bill" else item["name"]
        return {**(link(kind, item["id"], name) or {}), **found}

    items = group["items"]
    return {"total": dollars(group["total_cents"]), "count": len(items), "first": [row(i) for i in items[:PAGE_SIZE]]}


def _month_row(month: dict[str, Any]) -> dict[str, Any]:
    """A month's figures. A month with no balance, before the opening balance's date or with no
    opening balance at all, has no cash at its end (R151)."""
    row = {
        "month": month_name(month["month"]),
        "kind": month["kind"],
        "money_in": dollars(month["in_cents"]),
        "money_out": dollars(month["out_cents"]),
    }
    if month["kind"] != "past":
        row.update(
            expected_in=dollars(month["expected_in_cents"]),
            expected_out=dollars(month["expected_out_cents"]),
            likely_from_deals=dollars(month["likely_cents"]),
        )
    if month["balance_cents"] is not None:
        row["cash_at_end"] = dollars(month["balance_cents"])
        if month["kind"] != "past":
            row["cash_at_end_with_likely_deals"] = dollars(month["balance_with_deals_cents"])
    return row


NO_OPENING_BALANCE = (
    "No opening balance is set in Company settings, so the cash flow has money in and out "
    "but no cash balance. Someone can add the opening balance in Company settings."
)


def _cash_flow_shape(answers: Answers, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    answer = answers[0]
    if args.get("month"):
        shown = {invoice["id"]: INVOICE_SHOWN[invoice["shows_as"]] for invoice in answers[1]}
        content = {
            "month": month_name(answer["month"]),
            "coming_in_from_invoices": _expected_group(answer["coming_in"], "invoice", shown),
            "going_out_to_bills": _expected_group(answer["going_out"], "bill", shown),
            "likely_from_open_deals": _expected_group(answer["likely_deals"], "deal", shown),
        }
        return content, f"{content['coming_in_from_invoices']['total']} coming in"
    months = [_month_row(month) for month in answer["months"]]
    if answer["opening"] is None:
        content = {"cash_today": None, "no_opening_balance": NO_OPENING_BALANCE, "months": months}
        return content, "no opening balance"
    content = {
        "cash_today": dollars(answer["cash_today"]),
        "cash_at_end_of_forecast": dollars(answer["forecast_end"]),
        "cash_at_end_of_forecast_with_likely_deals": dollars(answer["forecast_end_with_deals"]),
        "opening_balance": {"amount": dollars(answer["opening"]["balance_cents"]), "on": day(answer["opening"]["on"])},
        "months": months,
    }
    return content, f"{content['cash_today']} today"


def _money_shape(answers: Answers, _args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    owed_to_us, we_owe = answers
    due = we_owe["due"]
    content = {
        "customers_owe_us": {"total": dollars(owed_to_us["owed"]["cents"]), "invoices": owed_to_us["owed"]["count"]},
        "overdue_from_customers": {
            "total": dollars(owed_to_us["overdue"]["cents"]),
            "invoices": owed_to_us["overdue"]["count"],
        },
        "owed_to_us_by_days_past_due": parts(owed_to_us["groups"]),
        "payments_received_by_month": {
            month_name(month["month"]): dollars(month["cents"]) for month in owed_to_us["payments"]
        },
        "we_owe_suppliers": {"total": dollars(we_owe["owed"]["total_cents"]), "bills": we_owe["owed"]["count"]},
        "overdue_to_suppliers": {
            "total": dollars(we_owe["overdue"]["total_cents"]),
            "bills": we_owe["overdue"]["count"],
        },
        "bills_due_in_the_next_30_days": {
            "total": dollars(due["total_cents"]),
            "count": due["count"],
            "bills": [
                {
                    **(link("bill", bill["id"], f"Bill {bill['bill_number']}") or {}),
                    "supplier": bill["supplier"],
                    "due": day(bill["due_date"]),
                    "category": CATEGORIES.get(bill["category"], bill["category"]),
                    "total": money(bill["total_cents"]),
                }
                for bill in due["bills"][:PAGE_SIZE]
            ],
        },
        "spending_by_month": {month_name(month["month"]): dollars(month["total_cents"]) for month in we_owe["months"]},
    }
    return content, f"{content['customers_owe_us']['total']} owed to us"


# The Journal and the company


def _journal_subject(args: dict[str, Any]) -> str:
    subject = "journal entries"
    if args.get("account"):
        subject += f" in {ACCOUNTS.get(args['account'], args['account'])}"
    if args.get("from") or args.get("to"):
        first = day(args["from"]) if args.get("from") else "the start"
        last = day(args["to"]) if args.get("to") else "today"
        subject += f" dated {first} to {last}"
    if args.get("q"):
        subject += f' matching "{args["q"]}"'
    return subject


def _journal_request(args: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    account = one_of(args, "account", ACCOUNTS)
    page = page_number(args)
    params = {**chosen(args, ("from", "to", "q")), "limit": PAGE_SIZE, "offset": (page - 1) * PAGE_SIZE}
    if account:
        params["account"] = account
    return [("/api/books/entries", params)]


def entry_row(entry: dict[str, Any]) -> dict[str, Any]:
    return {
        "date": day(entry["entry_date"]),
        "what": entry.get("label") or entry.get("description"),
        "document": entry.get("document"),
        "made_by": named(entry.get("created_by")),
        "lines": [
            {
                "account": ACCOUNTS.get(line["account"], line["account"]),
                "debit": money(line["debit_cents"]) if line["debit_cents"] else None,
                "credit": money(line["credit_cents"]) if line["credit_cents"] else None,
            }
            for line in entry["lines"]
        ],
    }


def _journal_shape(answers: Answers, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    answer = answers[0]
    page = {"total": answer["total"], "page": page_number(args), "page_size": PAGE_SIZE}
    return page_of(page, [entry_row(entry) for entry in answer["entries"]])


def _company_shape(answers: Answers, _args: dict[str, Any]) -> tuple[dict[str, Any], str]:
    company = answers[0]
    terms = company.get("payment_terms_days")
    content = {
        "name": company.get("company_name"),
        "address": company.get("address"),
        "email": company.get("email"),
        "phone": company.get("phone"),
        "tax": f"{company.get('tax_label')} {company.get('tax_rate')}%",
        "payment_terms": f"{terms} days" if terms is not None else None,
        "quote_numbers_start_with": company.get("quote_prefix"),
        "invoice_numbers_start_with": company.get("invoice_prefix"),
        "opening_balance": money(company.get("opening_balance_cents")),
        "opening_balance_on": day(company.get("opening_balance_on")),
    }
    return content, content["name"] or "no name yet"


# The tools

BOOLEAN = {"type": "boolean"}
ON = {"type": "string", "description": "An ISO date, such as 2026-11-30. Today when left out"}


def _record(kind: str, path: str, shape: Callable[[Answers, dict[str, Any]], tuple[dict[str, Any], str]], what: str):
    return BookTool(
        f"get_{kind}",
        what,
        _object({"id": ID}, ("id",)),
        lambda args: f"{kind} {args.get('id')}",
        lambda args: [(f"{path}/{record_id(args)}", {})],
        shape,
    )


def _single(answers: Answers, _args: dict[str, Any], row: Callable[[dict[str, Any]], dict[str, Any]], key: str):
    found = row(answers[0])
    return {key: found}, found["name"]


BOOK_TOOLS: tuple[BookTool, ...] = (
    BookTool(
        "list_products",
        "The price list, 25 rows a page: each product's unit price and description. Filters: q (part of the "
        "name), include_archived (products taken off the price list too).",
        _object({"q": STRING, "include_archived": BOOLEAN, "page": PAGE}),
        _products_subject,
        lambda args: [("/api/products", {})],
        _products_shape,
    ),
    _record(
        "product",
        "/api/products",
        lambda answers, args: _single(answers, args, product_row, "product"),
        "One product: its unit price and description.",
    ),
    BookTool(
        "list_quotes",
        "Quotes, 25 rows a page, each with what it shows as, its deal, organization, dates and totals. "
        "Filters: status (as it shows), deal_id, organization_id.",
        _object(
            {
                "status": {"type": "string", "enum": list(QUOTE_SHOWN)},
                "deal_id": ID,
                "organization_id": ID,
                "page": PAGE,
            }
        ),
        _quotes_subject,
        _quotes_request,
        _quotes_shape,
    ),
    _record("quote", "/api/quotes", _quote_shape, "One quote in full: its lines, totals, Prepared for and dates."),
    BookTool(
        "list_invoices",
        "Invoices, 25 rows a page, each with what it shows as, its deal, organization, dates, total and what's "
        "owed. Filters: shows_as, deal_id, organization_id.",
        _object(
            {
                "shows_as": {"type": "string", "enum": list(INVOICE_SHOWN)},
                "deal_id": ID,
                "organization_id": ID,
                "page": PAGE,
            }
        ),
        _invoices_subject,
        _invoices_request,
        _invoices_shape,
    ),
    _record(
        "invoice",
        "/api/invoices",
        _invoice_shape,
        "One invoice in full: its lines, totals, payments, what's owed and days late.",
    ),
    BookTool(
        "list_bills",
        "Bills from suppliers, 25 rows a page, each with its supplier, dates, total, category and notes. "
        "Filters: state (unpaid includes overdue), organization_id (the supplier), category.",
        _object(
            {
                "state": {"type": "string", "enum": list(BILL_SHOWN)},
                "organization_id": ID,
                "category": {"type": "string", "enum": list(CATEGORIES)},
                "page": PAGE,
            }
        ),
        _bills_subject,
        _bills_request,
        _bills_shape,
    ),
    _record(
        "bill",
        "/api/bills",
        lambda answers, args: _single(answers, args, bill_row, "bill"),
        "One bill in full: its supplier, dates, amounts, category and notes.",
    ),
    BookTool(
        "get_profit_and_loss",
        "Profit and loss for the month, quarter or year holding a day: revenue, expenses by category, profit "
        "and margin, each with its change from the period before.",
        _object({"period": {"type": "string", "enum": list(PERIODS)}, "on": ON}),
        _profit_and_loss_subject,
        _profit_and_loss_request,
        _profit_and_loss_shape,
    ),
    BookTool(
        "get_balance_sheet",
        "The Balance sheet on a day: what the business owns, what it owes, the owner's equity and profit to date.",
        _object({"on": ON}),
        _on_subject("the balance sheet"),
        lambda args: [("/api/books/balances", chosen(args, ("on",)))],
        _balance_sheet_shape,
    ),
    BookTool(
        "get_aged_balances",
        "Aged balances on a day, today or earlier: who owes us (customers) or whom we owe (suppliers), by "
        "organization and days past due, with each open invoice or bill.",
        _object({"view": {"type": "string", "enum": list(VIEWS)}, "on": ON}, ("view",)),
        _aged_balances_subject,
        _aged_balances_request,
        _aged_balances_shape,
    ),
    BookTool(
        "get_cash_flow",
        "The cash flow: money in and out for the last 12 months, cash today and the 3-month forecast. "
        "Given a month (YYYY-MM, this month or one of the next three), what's expected in it instead.",
        _object({"month": {"type": "string", "description": "A month as YYYY-MM, such as 2027-01"}}),
        _cash_flow_subject,
        _cash_flow_request,
        _cash_flow_shape,
    ),
    BookTool(
        "get_money",
        "The dashboard's Money section: what customers owe us and how late, payments by month, what we owe "
        "suppliers, the bills due in the next 30 days and spending by month.",
        _object({}),
        lambda args: "the Money section",
        lambda args: [("/api/invoices/money", {}), ("/api/bills/dashboard", {})],
        _money_shape,
    ),
    BookTool(
        "list_journal_entries",
        "The Journal's entries, newest first, 25 a page, each with its accounts' debits and credits. Filters: "
        "account, from and to (dates, both included), q (part of the description or document number).",
        _object(
            {"account": {"type": "string", "enum": list(ACCOUNTS)}, "from": DATE, "to": DATE, "q": STRING, "page": PAGE}
        ),
        _journal_subject,
        _journal_request,
        _journal_shape,
    ),
    BookTool(
        "get_company",
        "The company's details: its name, address, tax rate, payment terms, number prefixes and opening balance.",
        _object({}),
        lambda args: "the company's details",
        lambda args: [("/api/company", {})],
        _company_shape,
    ),
)
BY_NAME = {tool.name: tool for tool in BOOK_TOOLS}
