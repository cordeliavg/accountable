"""The books areas, copied from the course: their routers, their field messages, what each
holds, and where their documents keep their numbers (docs/specs/api.md, "Where the books code
meets this app").

Kept apart from `accountable.api`: the books code reads `api.PathId` and the like as it loads,
so `accountable.api` has to be whole before any of it is imported. Importing it from here,
after `accountable.api`, keeps that true whatever order the imports are sorted in.
"""

from collections.abc import Mapping
from types import ModuleType

from fastapi import Depends, FastAPI

from accountable import crm_cash
from accountable.aging import router as aging
from accountable.aging import schemas as aging_schemas
from accountable.auth.person import current_person
from accountable.bills import cash as bills_cash
from accountable.bills import labels as bills_labels
from accountable.bills import router as bills
from accountable.bills import schemas as bills_schemas
from accountable.bills import tables as bills_tables
from accountable.books import router as books
from accountable.books import schemas as books_schemas
from accountable.cash import Cash
from accountable.cashflow import router as cashflow
from accountable.cashflow import schemas as cashflow_schemas
from accountable.company import router as company
from accountable.company import schemas as company_schemas
from accountable.company.documents import Numbered
from accountable.holds import Hold
from accountable.invoices import cash as invoices_cash
from accountable.invoices import labels as invoices_labels
from accountable.invoices import schemas as invoices_schemas
from accountable.invoices import tables as invoices_tables
from accountable.invoices.routers import invoices, money, payments, pdf
from accountable.labels import Labels
from accountable.products import router as products
from accountable.products import schemas as products_schemas
from accountable.quotes import router as quotes
from accountable.quotes import schemas as quotes_schemas
from accountable.quotes import tables as quotes_tables

# Money's route comes before the invoices', so /api/invoices/money is never read as an invoice's id.
ROUTERS: tuple[ModuleType, ...] = (
    products,
    company,
    quotes,
    money,
    invoices,
    payments,
    pdf,
    bills,
    books,
    cashflow,
    aging,
)

# The messages for each books area's fields, by the word its routes start with after /api,
# such as "products". The CRM and products both have a description, and only the CRM's is
# required, so a request that reached a books area's route gets that area's messages.
AREA_MESSAGES: dict[str, Mapping[str, str]] = {
    "products": products_schemas.FIELD_MESSAGES,
    "company": company_schemas.FIELD_MESSAGES,
    "quotes": quotes_schemas.FIELD_MESSAGES,
    "invoices": invoices_schemas.FIELD_MESSAGES,
    "bills": bills_schemas.FIELD_MESSAGES,
    "books": books_schemas.FIELD_MESSAGES,
    "cash-flow": cashflow_schemas.FIELD_MESSAGES,
    "aged-balances": aging_schemas.FIELD_MESSAGES,
}

# Where each area keeps the numbers its documents take, so the company settings can check a
# new prefix against them without naming the areas (B6, here R77).
NUMBERED: tuple[Numbered, ...] = (*quotes_tables.NUMBERED, *invoices_tables.NUMBERED)

# What holds a record of another area, so no delete leaves it pointing at nothing (R97).
HOLDS: tuple[Hold, ...] = (*quotes_tables.HOLDS, *invoices_tables.HOLDS, *bills_tables.HOLDS)

# The money each area moves or expects, for the cash flow (R142-R163): invoices' money in, bills'
# money out, and the open deals as the likely deals.
CASH: tuple[Cash, ...] = (invoices_cash.CASH, bills_cash.CASH, crm_cash.CASH)

# What each area calls its records, by the kind of books entry they post, so the books name
# them without reading the area's tables (R127). A payment has no name of its own.
LABELS: dict[str, Labels] = {
    "invoice": invoices_labels.labels,
    "bill": bills_labels.labels,
    "bill_payment": bills_labels.labels,
}


def area_messages(path: str) -> Mapping[str, str] | None:
    """The messages of the books area whose route this path reached, or None for the CRM's routes."""
    parts = path.split("/")
    return AREA_MESSAGES.get(parts[2]) if len(parts) > 2 and parts[1] == "api" else None


def mount(app: FastAPI) -> None:
    """Every books route behind sign-in (R47), and what the areas share on the app."""
    app.state.numbered = list(NUMBERED)
    app.state.holds = list(HOLDS)
    app.state.labels = dict(LABELS)
    app.state.cash = list(CASH)
    for module in ROUTERS:
        app.include_router(module.router, dependencies=[Depends(current_person)])
