# Plan: The reports and the Money section

How [intent.md](intent.md) gets built, as `docs/specs/cash-flow.md` (R142–R163), `profit-and-loss.md` (R164–R182), `balance-sheet.md` (R183–R200), `aged-balances.md` (R201–R220) and `money.md` (R221–R229) describe it. The source is the course's `week2day4-end` branch, as before: "copied" means `git show week2day4-end:<path>` into the path given, then only the edits listed. The parts the earlier branches left out on purpose come back here.

## Files that change

### Backend

- `cash.py` (new, copied): `Cash`, `Day`, `Item`, how each area gives the cash flow its money.
- `invoices/cash.py`, `bills/cash.py` (copied), and `crm_cash.py` (new, from the course's `crm/cash.py`): the likely deals read this app's `db.deals`, its open stages, its `value_cents` and probability, with `money.expected_cents` for the expected revenue, so they agree with the dashboard's (intent decision 3).
- `cashflow/` (copied): `router`, `schemas`. `APIRouter(prefix="/api/cash-flow")`; the cash sources come from `app.state.cash`, which `areas.py` fills.
- `aging/` (copied): `ages`, `router`, `schemas`. `APIRouter(prefix="/api/aged-balances")`; `crm.tables` → `db`.
- `books/profit_and_loss.py` (copied), and the Profit and loss routes and schemas taken out of `books/router.py` and `books/schemas.py` in `invoices`, put back as the course has them.
- `invoices/routers/money.py` (copied), mounted before the invoices router so `/money` isn't read as an id; the bills' `/dashboard` route and its schemas, taken out in `bills`, put back.
- `areas.py`: the new routers and field messages, and `CASH` (invoices', bills' and the likely deals').

### Frontend

- Copied into `finance/`: `cashflow/`, `aging/`, the books' report parts (`pages/ProfitAndLoss`, `pages/BalanceSheet`, `profit/`, `BalanceBars`, `BalanceColumns`, `DateSlider`, `EntriesDialog`, `balance`, `test-balance`), `components/MoneySection`, `components/charts/{StackSegment,lateness,monthColumns}`, `invoices/MoneySection` with its charts, `bills/charts/` with the queries the reviewer had taken out in `bills`. With their tests.
- `finance/books/links.ts`: the four Accounting links, and `App.tsx` their routes, `/accounting` to Profit and loss.
- `pages/DashboardPage.tsx`: the Money section below the dashboard's own part, inside `.finance`, as the course's `App.tsx` adds it.
- The copied pages without the course's own padding, the main button at the right, every theme value and preflight reset they need checked against `finance/tailwind.css` and `components.css`, and every copied dialog (`MonthDialog`, the reports' `EntriesDialog`) giving focus back to its opener, each with a test seen to fail without it (AGENTS.md).

### Tests

- **Backend:** the course's `test_aged_balances.py`, `test_aged_balances_books.py`, `test_profit_and_loss.py`, `test_profit_and_loss_rules.py`, `test_money.py`, `test_bills_dashboard.py` and its cash flow tests, on this app's fixtures as before; the books' cash agreement (the course's J13); the speed of the reports at volume.
- **Frontend (Vitest):** the course's tests for what's copied; `UserMenu.test.tsx` (four Accounting links); the dashboard with the Money section.
- **End-to-end:** the course's `profit-and-loss.spec.ts`, `balance-sheet.spec.ts`, `aged-balances.spec.ts` and the Money section's parts of `invoices.spec.ts` and `bills.spec.ts`, on this app's helpers.

### Docs

- `STATUS.md`; the spec read back at the end.

## Order of work

1. Backend: cash sources and the cash flow; aged balances; Profit and loss; the two Money routes; their tests.
2. Frontend: the shared chart parts; the Money section on the dashboard; the three report pages and the menu; their tests.
3. End-to-end.
4. Finish: read back the spec; `STATUS.md`; `npm run check`.

## Risks

1. **The dashboard's own part.** The Money section goes under it; before-and-after screenshots show the part above unchanged.
2. **Two kinds of chart code.** The course's charts and this app's dashboard charts sit on one page; the course's are inside `.finance`, as every copied screen is.
3. **The sample data's size.** This app has 16 won deals, fewer than the course's, so course tests that count sample months or figures get this app's numbers, read from the API where they can be.
4. **Postgres.** The reports' sums as `numeric`, sent as digits: on the by-hand Supabase check before the merge.

## Build notes

Where the build differs from the plan above, and why.
