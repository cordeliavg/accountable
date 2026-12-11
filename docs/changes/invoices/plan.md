# Plan: Invoices, payments and the books

How [intent.md](intent.md) gets built, as `docs/specs/invoices.md` (R102–R118), `docs/specs/books.md` (R120–R132), the opening balance in `docs/specs/company.md` (R119) and the area files they touched describe it. The source is the course's `week2day4-end` branch, as in `products` and `quotes`: "copied" means `git show week2day4-end:<path>` into the path given, then only the edits listed. The bridge those two built (`fields.py`, `db.reading()`/`writing()`, `who.py`, `users.py`, `sample.py`, `holds.py`, `areas.py`, `finance/`) is reused; this plan lists only what it adds.

## Files that change

### Backend: the bridge, added to

- `months.py` (new, copied as it is): the last 12 months, which the books' totals by month, the ledger's chart and the sample invoices count in.
- `labels.py` (new, copied as it is): `Labels`, `AppLabels`, `names_of()`, how the books name an entry's record without reading another area's tables (R127).
- `search.py` (this app's): the course's `SearchText` and `holding()`, which the Journal's search uses (R129). This app's `fold()` and `search_text()` stay as they are.
- `areas.py`: the invoices' and the books' routers (`invoices`, `payments`, `pdf`, `books`), their field messages, invoices' `HOLDS` and `NUMBERED` beside quotes', and `app.state.labels` with invoices' labels. The invoices router is mounted before the books', as in the course.
- `rules/deletes.py` (this app's): a record that is itself held, now an organization an issued invoice was billed to, can't be deleted by any choice: `_refusal` says "Acme has 2 invoices, so it can't be deleted." for "all", "only" and "some" alike, as it already says for a held deal (R113, R97). `links()` already returns the record's own `held_by`.
- `db.py`: nothing new; the invoices' tables point at this app's `deals` and `organizations`.

### Backend: the books (copied)

- `backend/accountable/books/`: `__init__`, `accounts`, `describe`, `post`, `router`, `schemas`, `tables`. Changes:
  - `router.py` and `schemas.py`: the Profit and loss routes and schemas are taken out, and `profit_and_loss.py` isn't copied: they come with `reports`. `APIRouter(prefix="/api/books")`.
  - `post.py` keeps its bill postings as written: nothing calls them until `bills`.

### Backend: invoices (copied)

- `backend/accountable/invoices/`: `__init__`, `figures`, `labels`, `schemas`, `tables`, `sample_data`, `routers/{__init__,invoices,payments,pdf}`. Changes:
  - `APIRouter(prefix="/api/invoices")` in each router.
  - `crm.tables` → this app's `db.deals`, `db.organizations`, `db.contacts`.
  - The deal's stage is read from this app's `deals.stage`, `"won"` as here.
  - `sample_data.py`: stage changes from this app's `activities` (`kind = "stage_change"`, `details.to = "won"`), as `quotes/sample_data.py` reads them; no person (`teammate()` returns `None`, R49); the deal's value in cents (`value_cents`), so the lines add up to it to the cent.
  - Not copied: `cash.py` and `routers/money.py`, the cash flow's and the Money section's (intent decision 2).

### Backend: company settings, the opening balance put back

- `company/router.py`, `schemas.py`, `tables.py`, `sample_data.py`: the course's opening balance comes back as the course has it (`_opening_balance_problems`, `_post_opening_balance`, the fields and messages, the two columns), and the sample company gets `SAMPLE_OPENING_BALANCE_CENTS` on `opening_day(today)` with its entry posted, saved by nobody (R79, R119). `fill()` takes `today` again.

### Backend: quotes

- Nothing in `quotes/`: the link lives in invoices (`invoices.quote_id`, `POST /api/invoices/from-quote/{quote_id}`), which reads quotes' tables, as in the course.

### Backend: migration, seed and reset

- `backend/migrations/versions/0005_invoices.py` (new): `invoices` (with `quote_id` unique and `issue_order`), `invoice_lines`, `payments`, `journal_entries`, `journal_lines` with their checks and indexes, and `opening_balance_cents`, `opening_balance_on` on `company_settings`. Amounts are `BigInteger`; `sqlite_autoincrement`; RLS on Postgres, as `0003` and `0004` do. It only adds, so code from before it still runs (R2). The course's `0009` to `0014` are folded into it. Its tables are new and the opening balance starts blank, so there's nothing already there to post (R125): the course's backfill isn't needed, and the spec says so.
- `seed/load.py`: clears `journal_lines`, `journal_entries`, `payments`, `invoice_lines` and `invoices` before the quotes, then, after the quotes, calls `invoices.sample_data.fill()` and posts the opening balance's entry again from the settings it keeps (R125). `counts()` includes invoices.
- `api/testing.py`: the reset does the same, and puts back the sample company with its opening balance.
- `seed/volume.py`: clears the five new tables too, in the same order, and its test fills a file that already has invoices (the lesson from `quotes`).
- `main.py`: the first start writes the sample company before the sample data, as now, and its opening balance's entry.

### Frontend: the bridge, added to

- Copied as they are: `finance/lib/queryDefaults.ts`, `finance/components/ConfirmDelete.tsx`, `finance/components/charts/{useSize.ts,ChartTooltip.tsx,axes.ts}`.
- `components/UserMenu.tsx` (this app's): the Accounting group with Journal (R128), as the course's menu draws it, with this app's menu styles.
- `components/TopBar.tsx`: Invoices in Sales, between Quotes and Products (R74).
- `components/DeleteDialog.tsx`: a record that is itself held (an organization billed by an issued invoice) gets the held dialog with Close, as a held deal does.
- `App.tsx`: `/invoices`, `/invoices/:id`, `/accounting` (to the Journal), `/accounting/journal`, `/accounting/accounts/:key`, inside `Books`.
- `pages/DealPage.tsx` and `pages/OrganizationPage.tsx`: the Invoices panel after the Quotes panel, as the Quotes panel is placed.

### Frontend: invoices and the books (copied)

- `finance/invoices/`: `DraftForm`, `InvoiceChip`, `PaymentForm`, `QuoteInvoice`, `panels`, `queries`, `status`, `pages/Invoice`, `pages/Invoices` (and `SampleInvoice`, already here). Not copied: `MoneySection`, `charts/HowLate`, `charts/PaymentsChart` (intent decision 2). Changes: the panels drawn with this app's panel markup, as the Quotes panels are; the course's `px-5`/`px-6`/`mx-5` taken off and the main button at the right (AGENTS.md, "Code copied from the course").
- `finance/books/`: `AccountLink`, `AccountingPanel`, `EntryList`, `links`, `queries` (less the reports' parts), `useLoadMore`, `charts/BalanceChart`, `pages/Journal`, `pages/Ledger`, `test-books`. Not copied: the reports' pages and parts.
- `finance/company/SettingsPage.tsx` and `settings.ts`: the Cash panel and its fields put back as the course has them.
- `finance/quotes/pages/Quote.tsx`: `QuoteInvoice` (Create invoice / Open invoice) on an accepted quote, as the course has it.
- Every copied dialog (`PaymentForm`, `ConfirmDelete`, the New invoice deal picker) gives focus back to its opener, and every write button (Save draft, Issue, Void, Delete draft, Record payment, delete payment, Create invoice) ignores a second press with a ref, each with its Vitest test (AGENTS.md, "Testing").

### Tests

- **Backend**, copied with their fixtures mapped to this app's, as for quotes, each change listed in the build notes: `test_invoices.py`, `test_payments.py`, `test_invoice_figures.py`, `test_invoice_pdf.py` with `characterization/invoice-*.txt`, `test_quote_invoice.py`, `test_quote_invoice_figures.py`, `test_quote_invoice_numbers.py`, the invoices' half of `test_quote_invoice_pdfs.py`, `test_books.py`, `test_books_checks.py`, `test_books_journal.py`, `test_books_reads.py`; and the company settings' tests left out in `quotes` (the opening balance's 13, the 2 prefix ones against invoices' numbers). Tests about bills, the cash flow, the Money section or Profit and loss are left for their branches.
- **Backend, added to:** `test_deletes.py` (a deal with invoices; an organization billed by an issued invoice, refused by every choice; "only" on an organization whose deal holds a draft still working), `test_migrations.py` (`0005` on a database at `0004`, old code still running), `test_seed.py` (invoices, payments and entries seeded, the checks holding after the seed), `test_speed.py` (a Journal page and a ledger page at volume).
- **Frontend (Vitest):** the course's invoices and books tests that match the files copied, the settings page's Cash panel tests put back, and the Quote page's Create invoice. Added: `UserMenu.test.tsx` (Accounting), `TopBar.test.tsx` (Invoices), `DeleteDialog.test.tsx` (an organization held by an invoice), and the focus and double-press tests above.
- **End-to-end:** the course's `invoices.spec.ts`, `quote-to-invoice.spec.ts` and `journal.spec.ts`, adapted to this app's helpers and sample data; `delete.spec.ts` and `settings.spec.ts` touched where the new holds and the Cash panel change them.

### Docs

- `STATUS.md`; the spec read back at the end, against the code.

## Order of work

Each step runs its own tests before the next starts, and `npm run check:quick` passes at the end of each.

1. **Backend bridge.** `months.py`, `labels.py`, `search.py`'s additions.
2. **The books in the backend.** The module, then `test_books.py`'s posting tests through direct calls.
3. **Invoices in the backend.** Tables, migration `0005`, routers, figures, labels, PDF; `areas.py`; the invoices, payments, figures and PDF tests.
4. **The opening balance.** Company settings with it put back, and its tests.
5. **From a quote.** The route and its tests.
6. **Holds on deletes.** The record held itself; the delete tests.
7. **Sample data, seed, reset, volume.** The sample invoices and entries; the seed, migration, checks and speed tests.
8. **Frontend bridge and menus.** The copied libs and components; UserMenu, TopBar, routes.
9. **Invoices in the frontend.** Table, page, draft form, payments, panels, Create invoice on a quote, the Cash panel; tests.
10. **The Journal and the ledgers.** Pages, the Accounting panels; tests.
11. **End-to-end.** The three specs adapted; `delete.spec.ts` and `settings.spec.ts`.
12. **Finish the build.** Read back every part of the spec this change wrote, against the code; `STATUS.md`; `npm run check` until it passes.

## Risks

1. **Postings outside their save.** Every posting runs inside the save's own `db.writing()`; `test_books_checks.py` runs the three checks after every kind of change.
2. **Unused bill postings lowering coverage.** `post.py`'s bill functions run from no route until `bills`. If coverage drops under 80%, they're tested directly through `test_books.py`'s own calls, as the course's tests post them.
3. **Holds on an organization.** Before this change only deals were held. The delete rules learn the record's own hold, and the database refuses too (no delete rule on `invoices.organization_id`).
4. **Postgres.** The ledger's window function, the case-blind search, the partial and unique indexes, and BIGINT sums: checked by hand on Supabase before the merge, with the quotes' list.
5. **Course tests that assume the course's app.** Teammates, `stage_changes`, whole-dollar deal values, the course's day: mapped as in `quotes`, each listed in the build notes.
6. **The sample data's dates.** Invoices count from each won deal's stage change in `activities`; a deal won today gets a draft.

## Proof

- **Backend (pytest):** the course's invoices, payments, quote-to-invoice, PDF and books tests, with the three checks; the delete, migration, seed and speed additions.
- **Frontend (Vitest):** the course's invoices and books tests; the menus, the delete dialog, focus and double-press.
- **End-to-end (Playwright):** the course's invoices, quote-to-invoice and journal tests, adapted.
- **By hand:** at Deploy, with ui-check and the before/after screenshots.

## Build notes

Where the build differs from the plan above, and why.

**Found while building**

- **`CLEARED` in `seed/load.py`** lists the tables the sample data fills, each before those it points at, and `volume.py` and the test-only `DELETE /api/test/products` take it from there. `volume.py` had its own list in `quotes`, which a new table broke; sharing one list keeps them from parting again.
- **The opening balance's entry is posted by `load_sample_data`**, after it clears the books, from the settings it keeps, not by `company.sample_data.fill()`, whose entry the clearing that follows would take away.
- **New invoice's deal picker reads every won deal** (`useWonDeals()` in `finance/crm/queries.ts`), page after page, as New quote's reads the open ones: the course's read every deal.
- **The Invoices panels** are drawn with this app's linked lists, as the Quotes panels are: the number, or Draft in muted ink, then the total with what's owed under it, and the chip at the end.
- **Who issued, voided or recorded** says the name with no date, as this app's `WhoAndWhen` does since `quotes` (R49, R78): the dates are in the details and the payment's row. The spec says so.
- **`Ask`**, the invoice page's own question before issuing, voiding or deleting a payment, didn't give focus back to the button that opened it, as the course's copied dialogs don't (AGENTS.md). It reads the opener as `Confirm` does; two of the new tests failed without it.
- **A record held itself** (an organization an issued invoice was billed to) is refused by every delete choice in `rules/deletes.py` (`_held_itself`), and the delete dialog shows the held dialog for it, as for a held deal.
- **The `books` router keeps the course's `/api/books` reads** but not Profit and loss's (`/profit-and-loss`, `/profit-and-loss/entries`) or `profit_and_loss.py`, with the branches only they used.
- **Migration `0005` folds the course's `0009` to `0014`.** Its tables and the opening balance are new together, so nothing exists to post, and the course's backfill isn't brought (R125).

**Tests changed from the course's, and why**

- Backend: on the course's day (`courses_day`), with its teammates as the stand-in's people (`conftest.TEAMMATES`), errors in this app's shape (`error_of`, `detail`), `/api/company`, and this app's delete route. Left for `bills`: the bill postings' tests in `test_books.py`, the fourth check and its two tests in `test_books_checks.py`, the bill labels, and the Journal search that folds a supplier's accented name. `test_books_checks.py` expects more than 30 sample entries, not 100: this app's sample has 16 won deals and no bills. The query-count tests count only the books' reads, since this app's sign-in reads the person on every request. Not copied: `test_no_function_updates_or_deletes_a_journal_row_but_the_clearing_steps`, which reads source text (AGENTS.md); the three checks cover what it guarded.
- Vitest: this app's helpers (`test/finance`), `/company`, "doesn't exist", who with no date, the won deals' paged list for New invoice, and the record shapes this app's pages give the panels.
- End to end: the course's `invoices.spec.ts`, `quote-to-invoice.spec.ts` and `journal.spec.ts` on this app's helpers (`books.ts`). The dashboard's Money section checks wait for `reports`; the Journal's tests add 130 payments first, since this app's sample is under one page, and search Tax payable and "issued" in place of a supplier's bills.

**Not done, or done another way**

- `volume.py` doesn't add invoices or entries; `test_speed.py` adds 10,000 entries itself and holds the books' reads to 200ms.

**Found by the end-to-end tests**

- **The app runs on a data router now.** The draft's leave guard uses `useBlocker`, which only a data router has; this app used `BrowserRouter`, so every draft page threw. Vitest's tests use `createMemoryRouter`, so only the end-to-end tests caught it. `main.tsx` uses `createBrowserRouter` with one route that draws `<App />` and its own `<Routes>`.
- **`delete.spec.ts` adds its own organizations.** Every sample organization with a deal won in the last 12 months now has an issued invoice billed to it, which no choice can delete (R113); Brightwater Clinics is the one left. The choices are tried on organizations each test adds, and a new test checks a billed one offers only Close.
- **`settings.spec.ts`** expects a quote prefix of INV- to clash with the sample invoices' numbers too, as the course's test did.
- **The Journal and the ledger** had the course's `mx-6` on their panels, which the AGENTS.md rule named only as `px-5`, `px-6` and `mx-5`; it's taken off, and they line up at x=32 to 1408.
