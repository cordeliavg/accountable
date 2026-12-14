"""R59, R60: the books' read tools go through the route each screen uses, as the signed-in
person, and agree with it to the cent, written as dollars; the lists are narrowed and paged
by the tool, from the person's today; and the records with a page of their own are marked."""

from datetime import timedelta

import pytest
from conftest import headers_for

from accountable.auth.standin import ANA
from accountable.bills import schemas as bill_schemas
from accountable.books import accounts
from accountable.copilot import books, evidence
from accountable.copilot.formats import money
from accountable.copilot.inprocess import api_client
from accountable.invoices import figures

pytestmark = pytest.mark.anyio


async def run(client, name: str, **args):
    async with api_client(client.app, headers_for(client.app, ANA)["Authorization"], None) as api:
        return await books.BY_NAME[name].run(api, args)


def dollars(cents) -> str:
    return money(int(cents))


def refs(rows) -> list[str]:
    return [row["ref"] for row in rows]


# The app's own choices, as the areas that own them have them


def test_the_value_sets_agree_with_the_areas_that_own_them():
    from typing import get_args

    assert tuple(books.INVOICE_SHOWN) == get_args(figures.ShowsAs)
    assert tuple(books.CATEGORIES) == get_args(bill_schemas.Category)
    assert books.ACCOUNTS == {account.key: account.name for account in accounts.CHART}


# Products


async def test_the_price_list_leaves_out_archived_products_unless_asked(seeded_client):
    route = seeded_client.get("/api/products").json()
    active = [p for p in route if p["active"]]
    listed = await run(seeded_client, "list_products")
    assert listed.ok, listed.content
    assert listed.label == f"Looked up products: {len(active)} found"
    assert listed.content["total"] == len(active)
    first = listed.content["rows"][0]
    assert first == {
        "ref": f"product:{active[0]['id']}",
        "name": active[0]["name"],
        "unit_price": money(active[0]["unit_price_cents"]),
        "description": active[0]["description"],
        "archived": False,
    }
    every = await run(seeded_client, "list_products", include_archived=True)
    assert every.content["total"] == len(route)
    assert every.label.startswith("Looked up products, archived ones too:")


async def test_the_price_list_by_part_of_a_name_and_a_product(seeded_client):
    route = seeded_client.get("/api/products").json()
    word = route[0]["name"].split()[0].upper()
    expected = [p for p in route if p["active"] and word.casefold() in p["name"].casefold()]
    found = await run(seeded_client, "list_products", q=word)
    assert found.content["total"] == len(expected)
    assert found.label == f'Looked up products matching "{word}": {len(expected)} found'
    product = await run(seeded_client, "get_product", id=route[0]["id"])
    assert product.label == f"Looked up product {route[0]['id']}: {route[0]['name']}"
    assert product.content["product"]["unit_price"] == money(route[0]["unit_price_cents"])


# Quotes


async def test_quotes_by_what_they_show_as_on_the_persons_today(seeded_client, fixed_clock):
    route = seeded_client.get("/api/quotes").json()
    today = fixed_clock.today.isoformat()
    expired = [q for q in route if q["status"] == "sent" and q["valid_until"] < today]
    sent = [q for q in route if q["status"] == "sent" and q["valid_until"] >= today]
    assert expired, "the sample has an expired quote"
    found = await run(seeded_client, "list_quotes", status="expired")
    assert found.label == f"Looked up Expired quotes: {len(expired)} found"
    assert refs(found.content["rows"]) == [f"quote:{q['id']}" for q in expired]
    assert {row["shows_as"] for row in found.content["rows"]} == {"Expired"}
    assert (await run(seeded_client, "list_quotes", status="sent")).content["total"] == len(sent)
    # A day later, the quotes valid until today show as Expired too.
    fixed_clock.today += timedelta(days=1)
    later = [q for q in route if q["status"] == "sent" and q["valid_until"] < fixed_clock.today.isoformat()]
    assert (await run(seeded_client, "list_quotes", status="expired")).content["total"] == len(later)


async def test_a_quote_in_full(seeded_client):
    route = seeded_client.get("/api/quotes").json()[0]
    detail = seeded_client.get(f"/api/quotes/{route['id']}").json()
    found = await run(seeded_client, "get_quote", id=route["id"])
    assert found.label == f"Looked up quote {route['id']}: {route['number']}"
    quote = found.content["quote"]
    assert quote["ref"] == f"quote:{route['id']}"
    assert quote["total"] == money(detail["total_cents"])
    assert quote["deal"] == {"ref": f"deal:{detail['deal']['id']}", "name": detail["deal"]["name"]}
    assert len(found.content["lines"]) == len(detail["lines"])
    assert found.content["lines"][0]["amount"] == money(detail["lines"][0]["amount_cents"])


async def test_quotes_on_a_deal_are_narrowed_by_the_route(seeded_client):
    route = seeded_client.get("/api/quotes").json()
    deal_id = route[0]["deal_id"]
    on_deal = [q for q in route if q["deal_id"] == deal_id]
    found = await run(seeded_client, "list_quotes", deal_id=deal_id)
    assert found.content["total"] == len(on_deal)
    assert found.label == f"Looked up quotes on deal {deal_id}: {len(on_deal)} found"


# Invoices


@pytest.mark.parametrize("shows_as", ["overdue", "paid", "draft"])
async def test_invoices_by_what_they_show_as_agree_with_the_route(seeded_client, shows_as):
    route = [i for i in seeded_client.get("/api/invoices").json() if i["shows_as"] == shows_as]
    found = await run(seeded_client, "list_invoices", shows_as=shows_as)
    assert found.content["total"] == len(route)
    assert found.label == f"Looked up {books.INVOICE_SHOWN[shows_as].lower()} invoices: {len(route)} found"
    owed = sum(i["owed_cents"] for i in route)
    assert (
        sum(int(row["owed"].replace("$", "").replace(",", "").replace(".", "")) for row in found.content["rows"])
        == owed
    )


async def test_an_invoice_in_full(seeded_client):
    paid = next(i for i in seeded_client.get("/api/invoices").json() if i["shows_as"] == "paid")
    detail = seeded_client.get(f"/api/invoices/{paid['id']}").json()
    found = await run(seeded_client, "get_invoice", id=paid["id"])
    invoice = found.content["invoice"]
    assert found.label == f"Looked up invoice {paid['id']}: {paid['number']}"
    assert (invoice["name"], invoice["shows_as"], invoice["owed"]) == (paid["number"], "Paid", "$0.00")
    assert invoice["paid"] == money(detail["paid_cents"])
    assert len(found.content["payments"]) == len(detail["payments"])
    assert found.content["payments"][0]["amount"] == money(detail["payments"][0]["amount_cents"])


async def test_a_draft_invoice_is_named_as_its_page_names_it(seeded_client):
    draft = next(i for i in seeded_client.get("/api/invoices").json() if i["shows_as"] == "draft")
    found = await run(seeded_client, "get_invoice", id=draft["id"])
    assert found.content["invoice"]["name"] == "Draft invoice"


# Bills


async def test_bills_unpaid_overdue_and_paid_on_the_persons_today(seeded_client, fixed_clock):
    route = seeded_client.get("/api/bills").json()
    today = fixed_clock.today.isoformat()
    unpaid = [b for b in route if not b["paid_on"]]
    overdue = [b for b in unpaid if b["due_date"] < today]
    paid = [b for b in route if b["paid_on"]]
    for state, expected in (("unpaid", unpaid), ("overdue", overdue), ("paid", paid)):
        found = await run(seeded_client, "list_bills", state=state)
        assert found.content["total"] == len(expected), state
    found = await run(seeded_client, "list_bills", state="overdue")
    assert found.label == f"Looked up overdue bills: {len(overdue)} found"
    assert {row["shows_as"] for row in found.content["rows"]} == {"Overdue"}


async def test_bills_by_category_and_supplier(seeded_client):
    route = seeded_client.get("/api/bills").json()
    supplier = route[0]["organization"]["id"]
    expected = [b for b in route if b["organization"]["id"] == supplier and b["category"] == "software"]
    found = await run(seeded_client, "list_bills", organization_id=supplier, category="software")
    assert found.content["total"] == len(expected)
    assert found.label == f"Looked up bills in Software from organization {supplier}: {len(expected)} found"


async def test_a_bill_in_full(seeded_client):
    route = seeded_client.get("/api/bills").json()[0]
    found = await run(seeded_client, "get_bill", id=route["id"])
    bill = found.content["bill"]
    assert found.label == f"Looked up bill {route['id']}: Bill {route['bill_number']}"
    assert bill["supplier"] == {
        "ref": f"organization:{route['organization']['id']}",
        "name": route["organization"]["name"],
    }
    assert (bill["total"], bill["notes"]) == (money(route["total_cents"]), route["notes"])


# Paging and refusals


async def test_a_narrowed_list_gives_25_rows_and_the_full_total(seeded_client):
    route = seeded_client.get("/api/bills").json()
    assert len(route) > 25
    first = await run(seeded_client, "list_bills")
    assert (first.content["total"], len(first.content["rows"])) == (len(route), 25)
    assert first.content["showing"].startswith(f"rows 1 to 25 of {len(route)}")
    last_page = (len(route) - 1) // 25 + 1
    last = await run(seeded_client, "list_bills", page=last_page)
    assert len(last.content["rows"]) == len(route) - (last_page - 1) * 25


@pytest.mark.parametrize(
    "name, args, label",
    [
        ("list_invoices", {"shows_as": "late"}, "Couldn't look up late invoices"),
        ("list_bills", {"category": "food"}, "Couldn't look up bills in food"),
        ("get_aged_balances", {"view": "partners"}, "Couldn't look up aged balances for partners for today"),
        ("get_balance_sheet", {"on": "yesterday"}, "Couldn't look up the balance sheet on yesterday"),
        ("get_cash_flow", {"month": "2020-01"}, "Couldn't look up what's expected in Jan 2020"),
        ("get_invoice", {"id": 999_999}, "Couldn't look up invoice 999999"),
        ("list_journal_entries", {"page": 0}, "Couldn't look up journal entries"),
    ],
)
async def test_bad_arguments_reach_the_model_as_the_error(seeded_client, name, args, label):
    found = await run(seeded_client, name, **args)
    assert not found.ok
    assert found.label == label
    assert found.content["error"]


# The reports


async def test_profit_and_loss_agrees_with_its_screen(seeded_client):
    for period in ("month", "quarter", "year"):
        route = seeded_client.get("/api/books/profit-and-loss", params={"period": period, "on": "2026-11-15"}).json()
        found = await run(seeded_client, "get_profit_and_loss", period=period, on="2026-11-15")
        assert found.ok, found.content
        assert (
            found.label
            == f"Looked up profit and loss for the {period} holding Nov 15, 2026: {route['period']['label']}"
        )
        assert found.content["revenue"] == dollars(route["period"]["revenue_cents"])
        assert found.content["profit"] == dollars(route["period"]["profit_cents"])
        assert found.content["previous_period"]["period"] == route["previous"]["label"]
    november = await run(seeded_client, "get_profit_and_loss", on="2026-11-15")
    assert november.content["period"] == "November 2026"
    assert set(november.content["expenses_by_category"]) == set(books.CATEGORIES.values())


def test_changes_and_margins_are_written_as_profit_and_loss_writes_them():
    assert books.change({"kind": "percent", "value": 12}) == "+12%"
    assert books.change({"kind": "percent", "value": -8}) == "-8%"
    assert books.change({"kind": "percent", "value": 0}) == "0%"
    assert books.change({"kind": "points", "value": 21}) == "+2.1 pts"
    assert books.change({"kind": "new", "value": None}) == "New"
    assert books.change({"kind": "none", "value": None}) == "–"
    assert (books.margin(234), books.margin(-80), books.margin(None)) == ("23.4%", "-8.0%", "–")


async def test_the_balance_sheet_balances_and_agrees_with_its_screen(seeded_client):
    route = seeded_client.get("/api/books/balances", params={"on": "2026-10-31"}).json()
    found = await run(seeded_client, "get_balance_sheet", on="2026-10-31")
    assert found.label == "Looked up the balance sheet on Oct 31, 2026: Oct 31, 2026"
    cash = next(a for a in route["accounts"] if a["key"] == "cash")
    assert found.content["what_the_business_owns"]["Cash"] == dollars(cash["balance_cents"])
    assert found.content["total_owned"] == found.content["total_owed_and_owners"]
    today = await run(seeded_client, "get_balance_sheet")
    assert today.label == "Looked up the balance sheet for today: Dec 2, 2026"


@pytest.mark.parametrize("view", ["customers", "suppliers"])
async def test_aged_balances_agree_with_their_screen(seeded_client, view):
    route = seeded_client.get(f"/api/aged-balances/{view}").json()
    found = await run(seeded_client, "get_aged_balances", view=view)
    count = len(route["rows"])
    assert found.label == f"Looked up aged balances for {view} for today: {count} organizations"
    assert found.content["total"] == dollars(route["totals"]["total_cents"])
    first, row = found.content["organizations"][0], route["rows"][0]
    assert (first["ref"], first["name"], first["owed"]) == (
        f"organization:{row['id']}",
        row["name"],
        dollars(row["total_cents"]),
    )
    kind = "invoice" if view == "customers" else "bill"
    assert first["open_items"][0]["ref"] == f"{kind}:{row['items'][0]['id']}"
    earlier = await run(seeded_client, "get_aged_balances", view=view, on="2026-09-30")
    assert earlier.content["on"] == "Sep 30, 2026"


async def test_the_cash_flow_and_an_expected_month(seeded_client, fixed_clock):
    route = seeded_client.get("/api/cash-flow").json()
    found = await run(seeded_client, "get_cash_flow")
    assert found.label == f"Looked up the cash flow: {dollars(route['cash_today'])} today"
    assert len(found.content["months"]) == len(route["months"])
    assert found.content["cash_at_end_of_forecast"] == dollars(route["forecast_end"])
    month = fixed_clock.today.strftime("%Y-%m")
    expected = seeded_client.get("/api/cash-flow/expected", params={"month": month}).json()
    coming = await run(seeded_client, "get_cash_flow", month=month)
    assert coming.label.startswith(f"Looked up what's expected in {fixed_clock.today:%b %Y}:")
    assert coming.content["coming_in_from_invoices"]["total"] == dollars(expected["coming_in"]["total_cents"])
    assert coming.content["going_out_to_bills"]["first"][0]["ref"].startswith("bill:")
    # Each invoice and bill behind it carries its muted line, as in the lists (R60).
    invoices = {i["id"]: i for i in seeded_client.get("/api/invoices").json()}
    bills = {b["id"]: b for b in seeded_client.get("/api/bills").json()}
    rows = coming.content["coming_in_from_invoices"]["first"] + coming.content["going_out_to_bills"]["first"]
    _, records = evidence.based_on(
        " ".join(f"[[{r['ref']}]]" for r in rows), evidence.looked_up([tool_message(coming)])
    )
    today = fixed_clock.today.isoformat()
    lines = []
    for item in expected["coming_in"]["items"]:
        invoice = invoices[item["id"]]
        lines.append(f"{invoice['organization']['name']} · {books.INVOICE_SHOWN[invoice['shows_as']]}")
    for item in expected["going_out"]["items"]:
        bill = bills[item["id"]]
        lines.append(f"{bill['organization']['name']} · {'Overdue' if bill['due_date'] < today else 'Unpaid'}")
    assert [r["line"] for r in records] == lines
    assert {"Overdue", "Unpaid"} <= {line.rsplit(" · ", 1)[1] for line in lines}


async def test_the_cash_flow_without_an_opening_balance(seeded_client):
    """R151, R157, R159: with no opening balance, money in and out still show, with no cash balance."""
    cleared = seeded_client.patch("/api/company", json={"opening_balance_cents": None, "opening_balance_on": None})
    assert cleared.status_code == 200, cleared.text
    route = seeded_client.get("/api/cash-flow").json()
    found = await run(seeded_client, "get_cash_flow")
    assert found.ok, found.content
    assert found.label == "Looked up the cash flow: no opening balance"
    assert found.content["cash_today"] is None
    assert "Company settings" in found.content["no_opening_balance"]
    assert [m["money_in"] for m in found.content["months"]] == [dollars(m["in_cents"]) for m in route["months"]]
    assert all("cash_at_end" not in m for m in found.content["months"])


@pytest.mark.parametrize(
    ("name", "args"),
    [
        ("list_bills", {"state": ["overdue"]}),
        ("list_invoices", {"shows_as": {"is": "overdue"}}),
        ("get_profit_and_loss", {"on": 20261130}),
        ("list_journal_entries", {"from": 20261101}),
    ],
)
async def test_arguments_of_the_wrong_kind_go_back_to_the_model(seeded_client, name, args):
    """R58: a bad argument gives the model an error it can act on, never a server error."""
    found = await run(seeded_client, name, **args)
    assert not found.ok
    assert found.label.startswith("Couldn't look up")
    assert found.content["error"]


async def test_the_money_section(seeded_client):
    owed = seeded_client.get("/api/invoices/money").json()
    we_owe = seeded_client.get("/api/bills/dashboard").json()
    found = await run(seeded_client, "get_money")
    assert found.label == f"Looked up the Money section: {dollars(owed['owed']['cents'])} owed to us"
    assert found.content["overdue_from_customers"]["total"] == dollars(owed["overdue"]["cents"])
    assert found.content["we_owe_suppliers"]["total"] == dollars(we_owe["owed"]["total_cents"])
    assert found.content["bills_due_in_the_next_30_days"]["count"] == we_owe["due"]["count"]


async def test_the_journal_by_account_dates_and_text(seeded_client):
    params = {"account": "cash", "from": "2026-11-01", "to": "2026-11-30"}
    route = seeded_client.get("/api/books/entries", params=params).json()
    found = await run(seeded_client, "list_journal_entries", **params)
    assert found.label == f"Looked up journal entries in Cash dated Nov 1, 2026 to Nov 30, 2026: {route['total']} found"
    assert found.content["total"] == route["total"]
    entry = found.content["rows"][0]
    assert {line["account"] for line in entry["lines"]} & {"Cash"}
    text = route["entries"][0]["document"]
    matching = await run(seeded_client, "list_journal_entries", q=text)
    assert matching.content["total"] >= 1


async def test_the_companys_details(seeded_client):
    route = seeded_client.get("/api/company").json()
    found = await run(seeded_client, "get_company")
    assert found.label == f"Looked up the company's details: {route['company_name']}"
    assert found.content["tax"] == f"{route['tax_label']} {route['tax_rate']}%"
    assert found.content["opening_balance"] == money(route["opening_balance_cents"])


# What an answer is based on


async def test_the_books_records_are_marked_with_their_lines(seeded_client):
    invoices = await run(seeded_client, "list_invoices", shows_as="overdue")
    bills = await run(seeded_client, "list_bills", state="overdue")
    quotes = await run(seeded_client, "list_quotes")
    products = await run(seeded_client, "list_products")
    messages = [
        {"role": "tool", "content": books_result(outcome.content)} for outcome in (invoices, bills, quotes, products)
    ]
    invoice, bill = invoices.content["rows"][0], bills.content["rows"][0]
    quote, product = quotes.content["rows"][0], products.content["rows"][0]
    text = (
        f"{invoice['name']} [[{invoice['ref']}]], {bill['name']} [[{bill['ref']}]], "
        f"{quote['name']} [[{quote['ref']}]] and {product['name']} [[{product['ref']}]]. Not [[invoice:999999]]."
    )
    clean, records = evidence.based_on(text, evidence.looked_up(messages))
    assert "[[" not in clean
    assert [(r["kind"], r["name"], r["line"]) for r in records] == [
        ("invoice", invoice["name"], f"{invoice['organization']['name']} · Overdue"),
        ("bill", bill["name"], f"{bill['supplier']['name']} · Overdue"),
        ("quote", quote["name"], f"{quote['organization']['name']} · {quote['shows_as']}"),
        ("product", product["name"], product["unit_price"]),
    ]


def tool_message(outcome) -> dict:
    return {"role": "tool", "content": books_result(outcome.content)}


def books_result(content) -> str:
    from accountable.copilot.tools import wrap

    return wrap("a_books_tool", content)


async def test_every_books_tool_only_reads(seeded_client):
    """R61: no books tool changes anything. Each one, run on the sample, only reads."""
    invoice_id = seeded_client.get("/api/invoices").json()[0]["id"]
    ids = {
        "get_product": seeded_client.get("/api/products").json()[0]["id"],
        "get_quote": seeded_client.get("/api/quotes").json()[0]["id"],
        "get_invoice": invoice_id,
        "get_bill": seeded_client.get("/api/bills").json()[0]["id"],
    }
    methods: list[str] = []

    async def record(request):
        methods.append(request.method)

    async with api_client(seeded_client.app, headers_for(seeded_client.app, ANA)["Authorization"], None) as api:
        api.event_hooks = {**api.event_hooks, "request": [*api.event_hooks["request"], record]}
        for tool in books.BOOK_TOOLS:
            methods.clear()
            args = {"id": ids[tool.name]} if tool.name in ids else {"view": "customers"} if "aged" in tool.name else {}
            outcome = await tool.run(api, args)
            assert outcome.ok, (tool.name, outcome.content)
            assert methods and set(methods) == {"GET"}, (tool.name, methods)
