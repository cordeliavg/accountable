# Plan: Bills

How [intent.md](intent.md) gets built, as `docs/specs/bills.md` (R133–R141) and the area files it touched describe it, with bills' postings and the fourth check in `docs/specs/books.md`. The source is the course's `week2day4-end` branch, as in `invoices`: "copied" means `git show week2day4-end:<path>` into the path given, then only the edits listed. The bridge the earlier changes built is reused; this plan lists only what it adds.

## Files that change

### Backend

- `backend/accountable/bills/` (copied): `__init__`, `books`, `labels`, `router`, `schemas`, `tables`, `sample_data`. Changes:
  - `APIRouter(prefix="/api/bills")`; `crm.tables` → this app's `db.organizations`; a person's name from `display_name`.
  - `router.py` and `schemas.py`: the `/dashboard` route and its schemas (the Money section's) are taken out, with the helpers only it used: they come with `reports`.
  - `sample_data.py`: the six suppliers are added through this app's organization columns (`name_key`, `search_name` and the like, as `seed/load.py` adds organizations), by nobody; the course's four customers that send bills are mapped to four of this app's sample customers that already have issued invoices (intent decision 2); no person (`teammate()` returns `None`, R49).
  - Not copied: `cash.py` (the cash flow's).
- `areas.py`: bills' router, field messages, `HOLDS` and `LABELS` (`bill` and `bill_payment`).
- `backend/migrations/versions/0006_bills.py` (new): `bills` with its unique `(organization_id, bill_number_key)` index and category check, BIGINT amounts, `sqlite_autoincrement`, RLS on Postgres. It only adds a table (R2), and posts nothing (R125).
- `seed/load.py`: `bills` in `CLEARED`, before the organizations; `bills.sample_data.fill()` after the invoices; `counts()` includes bills; the seed's messages name bills.
- `rules/deletes.py`: nothing new; a bill holds its supplier through the holds, and `_held_itself` already refuses a held organization.

### Frontend

- `finance/bills/` (copied): `BillForm`, `BillsPanel`, `DeleteBill`, `MarkPaidDialog`, `pages/Bill`, `pages/Bills`, `queries`, `status`, with their tests. Not copied: `charts/` (the Money section's). Changes: the course's own horizontal padding and margins taken off and the main button at the right; the organization's panel drawn with this app's panel markup, as the Quotes and Invoices panels are; every theme value and preflight reset they need checked against `finance/tailwind.css` and `components.css` (AGENTS.md).
- `components/TopBar.tsx`: the Purchases group with Bills (R74).
- `App.tsx`: `/bills` and `/bills/:id`, a record page.
- `pages/OrganizationPage.tsx`: the Bills panel after the Invoices panel (R140).
- Every copied dialog (the bill form, Mark paid, the delete) gives focus back to its opener, and every write button (Save bill, Mark paid, Mark unpaid and its Undo, Delete) ignores a second press with a ref, each with its Vitest test (AGENTS.md).

### Tests

- **Backend:** the course's `test_bills.py`, mapped to this app's fixtures as in `invoices`, less its dashboard tests (`test_bills_dashboard.py` waits for `reports`); the bill tests left out of `test_books.py`, `test_books_journal.py` and `test_books_reads.py` in `invoices`, and `test_books_checks.py`'s fourth check and its two tests, put back as the course has them; `Make.bill` in `conftest.py`; `test_deletes.py` (an organization with bills refused by every choice); `test_migrations.py` (`0006`); `test_seed.py` (the sample bills, and the four checks after the seed).
- **Frontend (Vitest):** the course's bills tests that match the files copied; `TopBar.test.tsx` (Purchases); `OrganizationPage`'s panel; the focus and double-press tests above.
- **End-to-end:** the course's `bills.spec.ts`, on this app's helpers; the Journal's search that folds a supplier's accented name, left out in `invoices`.

### Docs

- `STATUS.md`; the spec read back at the end, against the code.

## Order of work

Each step runs its own tests before the next starts.

1. **Backend:** tables, migration, router, books, labels, areas; `test_bills.py`; the books' bill tests and the fourth check.
2. **Sample data and seed:** the suppliers and bills; the seed, checks and migration tests.
3. **Frontend:** the copied screens, the top bar, the routes, the organization's panel; their tests.
4. **End-to-end:** `bills.spec.ts` and the Journal search.
5. **Finish:** read back the spec; `STATUS.md`; `npm run check`.

## Risks

1. **Organizations added by the sample data.** Six new organizations change the Organizations table's sample rows and counts, which older tests may count; each such test is listed in the build notes.
2. **Held organizations.** Four more sample organizations become suppliers; they're chosen among those already held by invoices, so the delete tests' Brightwater Clinics stays free.
3. **The fourth check's file.** `test_books_checks.py` gets back the course's text for the fourth check, word for word.
4. **Postgres.** The unique index on the case-folded number and the BIGINT sums: on the by-hand Supabase check before the merge.

## Build notes

Where the build differs from the plan above, and why.

**Found while building**

- **SQLite's `lower()` knows only A to Z**, so the Journal's search, which compares `lower()` on both sides as the course's does, missed "École" for "école" since `invoices`, against R129. The course registers a `lower()` for every language on SQLite; `db.py` now does too. `invoices` had left out the test that shows it, as a bill test; it's back, and fails without the fix.
- **`--bar-soft`**, Other's category color, wasn't a token here (AGENTS.md's check on theme values caught it before it shipped): it's in `tokens.css`, with the course's values, and mapped in `finance/tailwind.css`.
- **The supplier picker reads every organization, page after page** (`useOrganizations()` in `finance/crm/queries.ts`), as the deal pickers do.
- **The organization's Bills panel** is drawn with this app's linked lists, the due date under the number, and scrolls past about eight rows (`.linked.scrolls`).
- **The delete question** drops "It will leave the dashboard's Money section.", which comes with `reports`.
- **The sample adds six organizations**, so the counts of sample organizations in `test_seed.py`, `test_startup.py`, `start.spec.ts` and `tables.spec.ts` go from 16 to 22, and Ferrous Works, which now sends bills too, is held by "1 invoice and 1 bill".

**Tests changed from the course's, and why**

- Backend: `test_bills.py` on the course's day, its teammates the stand-in's three people, this app's error shape and delete route; its dashboard tests wait for `reports`. The books' tests are the course's again, with the bill tests `invoices` left out and the fourth check; their query counts count only the books' and the names' reads, and `test_no_function_updates_or_deletes_a_journal_row_but_the_clearing_steps` stays out, since it reads source text.
- Vitest: the paged organizations list (`EVERY_ORGANIZATION`, `onePage` in `test/finance`), "doesn't exist", who with no date, the panel's linked list.
- End to end: the course started each bills test on an empty database; here each adds a supplier of its own and reads the table through its search. The Money section's test waits for `reports`.
