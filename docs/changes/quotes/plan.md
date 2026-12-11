# Plan: Quotes, and the company's settings

How quotes and the company settings in [intent.md](intent.md) get built, as `docs/specs/company.md` (R75–R85), `docs/specs/quotes.md` (R86–R101) and the area files they touched describe them. The source is the course's `week2day4-end` branch, as in `products`: "copied" means `git show week2day4-end:<path>` into the path given, then only the edits listed. The bridge `products` built (`fields.py`, `db.reading()`/`writing()`, `who.py`, `users.py`, `sample.py`, `finance/`) is reused; this plan lists only what it adds.

## Files that change

### Dependencies

- `pyproject.toml`, `uv.lock`: `reportlab` and `pillow`, at the course's versions (`reportlab>=5.1.0`, `pillow>=13.0.0`).
- `frontend/package.json`, `package-lock.json`: `cmdk` (`^1.1.1`) for the two searchable pickers (R87, R88), and `date-fns` (`^4.4.0`), which the quote page and the sample invoice use for their dates.
- `shared/` (new, at the repo's root, copied): `accent-cases.json`, `document-designs.json`, `document-fonts.json`, `document-layout-cases.json`, `settings-cases.json`, `totals-cases.json`. The backend and the frontend both read them, so both sides run the same cases (R81, R82, R83). `expected-revenue-cases.json` and `website-cases.json` aren't brought: this app has its own rules for those.

### Backend: the bridge, added to

- `db.py`: `ROOT`, the repo's root, which the course's `company/layout.py` and `fonts.py` read `shared/` from.
- `fields.py`: from the course's `api.py`, `ExactNumbersRoute` (a JSON number with a point read as a `Decimal`, R77's tax rate) and the email check (`_email`, `Email`), with R13's message. `accountable.api` re-exports them.
- `holds.py` (new, copied as it is): `Hold`, `holding()`, `refuse_if_held()`. `main.py` puts every area's holds on `app.state.holds` (only quotes' for now), as the course does.
- `rules/deletes.py` (this app's): before any plan is made, it asks the holds. A deal with quotes:
  - `links()` returns `held_by` for the record (`[{noun: "quote", count: 2}]`) and, for an organization or a contact, which of its linked deals are held, so the dialog can say so and not offer them;
  - `delete_record()` refuses with 409 and R97's words when the record is a held deal, or when the plan would delete a held deal ("all", or a held deal ticked in "some"). "only" always works, since it deletes no deal.
  - The check runs inside the delete's own transaction, under the write lock (R3), so a quote added meanwhile is seen.
- `api/deletes.py`: passes the holds (`Holds` dependency) to the rules.
- `main.py`: `app.state.holds` and `app.state.numbered` (quotes' `NUMBERED`, which the company settings read to check a new prefix, R77), and the area messages for `company` and `quotes`.
- `users.py`: `TEAMMATES = ()`, so the course's sample data, which hands its records to teammates in turn, hands them to nobody: "Sample data" (R49).

### Backend: company settings (copied)

- `backend/accountable/company/`: `__init__`, `characters`, `documents`, `fonts` (with the `fonts/` folder and its licenses), `layout`, `lines`, `logo`, `pdf`, `router`, `schemas`, `tables`, `tax`, `sample_data` and `sample-logo.png`. Changes:
  - `router.py`:
    - `APIRouter(prefix="/api/company", ...)`, since `/api/settings` is each person's own (R51);
    - the opening balance is taken out: `_opening_balance_problems`, `_post_opening_balance` and the `books` import (intent decision 2);
    - `users.c.name` reads `display_name`.
  - `schemas.py`: the opening balance's fields and messages are taken out.
  - `tables.py`: the `opening_balance_cents` and `opening_balance_on` columns are taken out.
  - `sample_data.py`: `fill()` writes only `SAMPLE_COMPANY` and the logo, saved by nobody (R79). The opening balance, `months` and `add_missing_teammates` are taken out.
- `backend/migrations/versions/0004_quotes.py` (new): `company_settings` with its one row holding R79's defaults (blank name, Sales tax at 0, 30 days, `QT-`, `INV-`, Classic, `#073B4C`), `company_logo`, `number_counters`, `quotes` with the one-accepted-per-deal unique index, and `quote_lines`. Foreign keys to `users`, `deals` (no delete rule, so the database refuses too) and `products`; `sqlite_autoincrement`; RLS on Postgres, as `0003` does. It only adds tables, so code from before it still runs (R2).
- **Starting values (R79).** The made-up company is written where a new database gets its sample data, not by `npm run seed`:
  - `main.py`'s first start (`upgrade()` made the tables) calls `company.sample_data.fill()` after `load_sample_data()`;
  - `api/testing.py`'s reset puts the company settings back to the made-up company too;
  - `seed/load.py` never touches `company_settings` or `company_logo`.

### Backend: quotes (copied)

- `backend/accountable/quotes/`: `__init__`, `document`, `router`, `schemas`, `tables`, `sample_data`. Changes:
  - `APIRouter(prefix="/api/quotes")`.
  - `crm.tables` → this app's `db.deals`, `db.organizations`, `db.contacts` (same column names: `stage`, `organization_id`, `main_contact_id`, `name`, `email`).
  - **Accepting (R94)**, in `router.accept_quote`, replaces `rules.change_stage(...)` with this app's own move, in the same `db.writing()`:
    - `stages.move_deal(conn, deal_id, "won", by=user)`, so the probability, the stage-change entry, the close date, the customer status and the top of the Won column are what a drag makes (R23–R26, R29);
    - then `value_cents = quote.subtotal_cents`, to the cent, not the course's whole dollars;
    - what it reports (`close_date`, `new_customer`) is read from before and after the move, since this app's `move_deal` returns nothing.
    - `rules.OPEN_STAGES` → this app's `stages.OPEN_STAGES`.
  - `tables.py`: `NUMBERED` and `HOLDS` as the course has them.
  - `sample_data.py`:
    - stage changes are read from this app's `activities` (`kind = "stage_change"`, `details.to`), not the course's `stage_changes` table;
    - a deal that started at or past Proposal has no move to Proposal, so its quotes date from the day after the deal was added;
    - `_local_day` uses the clock's zone, as `sample.moment()` does (R56);
    - no quote is put down to a person: `created_by` and the accepted quote's changer come from the sample deals and their stage changes, which have none here, and `_next_teammate()` returns `None`, so every sample quote is "Sample data" (R49);
    - `PLAYS` is kept; it's applied in turn to this app's 11 deals in Proposal and Negotiation, and accepted quotes go on the deals won this month or the two before.
- `sample.py`: the rest of the course's helpers, `Line`, `PriceList`, `lines_toward()` and `sold_lines()`, copied, with the deal's value read in cents (`value_cents`), so an accepted quote's lines add up to it to the cent.
- `seed/load.py`: deletes `quote_lines`, `quotes` and `number_counters` before the deals, then calls `quotes.sample_data.fill()` after the products. `counts()` includes quotes. The seed's own messages (`seed/__main__.py`) name products and quotes among what it replaces, and say the company settings are kept.
- `api/testing.py`: the reset clears `quote_lines`, `quotes` and `number_counters` through `load_sample_data`, and puts the made-up company back (above).
- Not copied: `crm/search.py`, `search.py` (quotes aren't in the top bar's search, decision 3), the invoices' quote routes, `0013_invoice_quote`.

### Frontend: the bridge, added to

- Copied into `finance/` as they are: `components/Confirm`, `components/RecordPicker`, `lib/dates`, `lib/files`, `lib/useToday`, `lib/useCloseIfUnreadable`.
- `finance/lib/api.ts`: `fetchFile()` and `download()`, as the course has them, through this app's client (its token and its renewal on a 401).
- `finance/crm/deals.ts` (new, small): `isOpen(stage)`, from this app's stages.
- `finance/crm/queries.ts` (new, small): the types the panels and the deal picker use (`Stage`, `DealDetail`, `OrganizationDetail` as `{id, name, stage}`), and `useDeals()` for the picker, reading this app's `GET /api/deals?open=true`, which pages at 100: the picker sends what's typed as `q`, so it searches every open deal, not the first page only.
- `finance/components/RecordLayout.tsx`: `WhoAndWhen` and the "Last changed by" line drawn with this app's `AddedBy` wording, with no date (R49, R78).

### Frontend: company settings (copied)

- `finance/company/`: `DocumentDrawing`, `DocumentsPanel`, `SettingsPage`, `accent`, `characters`, `documentPreview`, `layout`, `settings`, `tax`; and `finance/invoices/SampleInvoice.tsx`, the Documents panel's preview. Changes:
  - `shared/` imports one folder further up (`../../../../shared/`).
  - `settings.ts`: the path is `/company` and `/company/logo`, and the query key is `["company"]`: the course's `["settings"]` is this app's key for each person's own settings, and sharing it would mix the two.
  - The opening balance's fields are taken out of the form, its schema and its tests.
- `App.tsx`: the `/settings` route, inside `Books`, with no section marked as current (R76).
- `components/UserMenu.tsx`: "Company settings", opening `/settings` (R50).

### Frontend: quotes (copied)

- `finance/quotes/`: `QuoteForm`, `QuotePreview`, `StatusChip`, `dialogs`, `panels`, `queries`, `status`, `pages/Quote`, `pages/Quotes`. Changes:
  - `queries.ts`: an accepted quote's answer carries `value_cents`, and `status.ts`'s message shows it with cents ("Won at $48,000.50").
  - `panels.tsx` is drawn with this app's panel styles, since it sits on this app's CRM pages (below).
  - No `searchGroups`.
- `App.tsx`: `/quotes`, `/quotes/new` and `/quotes/:id`. The table is a wide page; a quote's own page follows the record-page rule.
- `components/TopBar.tsx`: Quotes in the Sales menu, before Products (R74).
- `pages/DealPage.tsx` and `pages/OrganizationPage.tsx`: the Quotes panel after the details (R16, R18, R101), rendering the course's `DealQuotes`/`OrganizationQuotes` inside a `.finance` block, given the record's `{id, name, stage}`.
- `components/DeleteDialog.tsx` and `api/types.ts`: R97's cases:
  - a deal with quotes: titled "<name> can't be deleted", the reason, and only Close;
  - an organization or a contact whose deals have quotes: "Delete everything" off with the reason, those deals not tickable in "Choose which to delete", "Delete only this record" as before;
  - a 409 from the delete itself shows its words in the dialog.

### Tests

- **Backend**, copied with their fixtures mapped to this app's (`api`, `make`, `sign_in_as`, the stand-in's people, the fixed clock), as `test_products.py` was. Any test changed is listed in the build notes with its reason:
  - `test_company_settings.py` (65, less the 4 on the opening balance), `test_numbers.py` (6), `test_quotes.py` (56), `test_quote_pdf.py` (7), `test_document_fonts.py` (9), `test_document_layout.py` (12), with `pdf_text.py` and `characterization/quote-*.txt`.
  - In `test_quotes.py`, accepting is checked against this app's rules: the stage-change entry in `activities`, the value in cents, the status-change entry on the contact.
  - Not copied: `test_settings.py` (the course's environment settings), and the invoice tests.
- **Backend, new or added to:**
  - `test_deletes.py`: a deal with quotes refused from the deal, from its organization ("all" and "some" with it ticked) and from its main contact; "only" still works; the links answer names what holds; a quote added between the dialog and the delete is caught.
  - `test_migrations.py`: `0004_quotes` on a database at `0003`, the old code still running after it, and the default company row.
  - `test_seed.py`: the seed adds the sample quotes, numbered from QT-0001, and leaves the company settings as they were; the first start writes the made-up company; the test reset puts it back.
  - `test_bridge.py`: `ExactNumbersRoute` keeps every digit; the holds are on the app.
  - `test_speed.py`: the quotes list with 2,000 quotes under 1 second.
- **Frontend (Vitest)**, the course's, copied: company (71 tests across 7 files, less the opening balance's) and quotes (72 across 6). Added to: `DeleteDialog.test.tsx` (R97's three cases), `TopBar.test.tsx` (Quotes in Sales), `UserMenu.test.tsx` (Company settings), `finance/lib/api.test.ts` (`fetchFile` and `download` renew once on a 401).
- **End-to-end (Playwright)**: the course's `quotes.spec.ts` (9) and `settings.spec.ts` (8), with their helpers written on this app's API, as `products.spec.ts` was.

### Docs

- `STATUS.md`, `concerns-and-risks.md` (the holds on deletes, `shared/` read at start), and the spec read back at the end.

## Order of work

Each step runs its own tests before the next starts, and `npm run check:quick` passes at the end of each.

1. **Dependencies and `shared/`.** `reportlab`, `pillow`, `cmdk`, `date-fns`; the six case files.
2. **Company settings in the backend.** The module without the opening balance, the migration with its default row, `ExactNumbersRoute`, the email check, the first-start and reset writes, then the course's settings, numbers, fonts and layout tests until they pass.
3. **Quotes in the backend.** The module, the tables, `NUMBERED`, accepting through `stages.move_deal`, then `test_quotes.py` and `test_quote_pdf.py`.
4. **Holds on deletes.** `holds.py`, `rules/deletes.py`, `api/deletes.py`, with the delete tests.
5. **Sample data.** The sample quotes on this app's deals, the seed's order and messages, the migration, seed and speed tests.
6. **The frontend bridge, added to.** The copied components and libs, `fetchFile`/`download`, `finance/crm/`.
7. **Company settings in the frontend.** The page, the route, the user menu, with its tests.
8. **Quotes in the frontend.** The table, the page, the dialogs, the panels on deals and organizations, Sales, the delete dialog, with their tests.
9. **End-to-end.** `quotes.spec.ts` and `settings.spec.ts`, adapted.
10. **By hand.** `npm run dev:offline`, light and dark, 1440px and 1280px: Company settings and its preview in the three designs; a quote added from a deal, saved, sent, accepted (the board then shows the deal at the top of Won with its value), declined, copied; each PDF opened; the Quotes table and its figures; the panels; a deal with quotes refusing its delete. Screenshots of every existing section before and after, which must match apart from the Quotes panels and the menus.
11. **Finish the build.** Read back `company.md`, `quotes.md` and every part of the area files this change wrote, against the code; update `STATUS.md`; `npm run check` until it passes.

## Risks

1. **Two moves to Won.** The course had its own `change_stage`; here accepting calls this app's `stages.move_deal`, so there's only one. Accepting's tests check it against a drag's results field by field.
2. **The shared query key.** The course's company settings and this app's own settings both use `["settings"]`: renamed to `["company"]`, and a test saves one and checks the other isn't overwritten in the cache.
3. **Deletes that would orphan a quote.** The database refuses too (no delete rule on `deal_id`), so a gap in the dialog's rules ends in a refused save, never a quote pointing at nothing. The holds check comes first, so the person gets R97's words, not a server error.
4. **The team's database.** The migration gives it the default company, never the made-up one. `npm run seed` on it adds sample quotes that take the company's details as saved there, or blank ones if none is saved; it never writes the made-up company. The by-hand check on Supabase before the merge (testing.md) adds a quote, sends it, accepts it, and downloads its PDF.
5. **`shared/` and the fonts at start.** The backend reads `shared/` and the bundled fonts when it loads, so a missing file stops it starting rather than failing a download. Render builds from the whole repo, so both are there; a test loads them from a fresh import.
6. **Postgres.** The one-accepted-per-deal partial index, `BigInteger` amounts and `AUTOINCREMENT` behave differently there, and CI has no Postgres: the Supabase check above covers them.
7. **Course tests that assume the course's app.** Its teammates, its `stage_changes` table and whole-dollar values: mapped in the fixtures, or changed to this app's rule, each listed in the build notes.
8. **Old `__pycache__` folders.** Checking out the course's branch left `__pycache__` folders under `backend/accountable/` for `company/`, `quotes/` and others (git ignores them). They hold no source, so Python doesn't import them, but they're cleared before step 2 so nothing stale is ever mistaken for the copied code.

## Proof

- **Backend (pytest):** the course's company, numbers, fonts, layout, quotes and PDF tests, with the PDFs' text checked against the course's saved copies; the delete, migration, seed, bridge and speed additions.
- **Frontend (Vitest):** the course's company and quotes tests; the delete dialog, the menus and the API bridge.
- **End-to-end (Playwright):** the course's quotes and settings tests, adapted.
- **By hand:** step 10, and every existing section looking as it did.

## Build notes

Where the build differs from the plan above, and why.

**Owner's decisions during the build**

- **A deal is worth up to $1 trillion** (`schemas.ValueCents`, R14), as a product's price and a quote's subtotal are, so an accepted quote's value always fits its deal's own form. It was $100 billion.
- **Test files are left out of the rule that only `tokens.css` writes a color** (`tokens.test.ts`), as the course left them out: their colors are data, such as an accent color a person types.

**Found while building**

- **`deals.value_cents` was an INTEGER**, so on Postgres a deal over $21,474,836.47 failed to save, already before this change, and accepting a bigger quote would have too. `0004` makes it a BIGINT on Postgres (SQLite's integers already hold 64 bits), and `db.py` says so with `BigInteger().with_variant(Integer, "sqlite")`. Only Supabase can show it, in the by-hand check before the merge.
- **`areas.py`, not `main.py`, joins the books areas** (routers, field messages, `NUMBERED`, `HOLDS`), and `main.py` mounts it and the test-only reset after `accountable.api` is whole. Ruff sorts the imports, and the books code reads `api.PathId` and the like as it loads, so importing it from inside `accountable.api` failed whenever a books module sorted before `fields`. Products had worked only because "products" sorts after "fields". `test_bridge.py` and the API spec follow it.
- **The made-up company is written before the sample data**, on first start and in the reset, since the sample sent quotes keep the company's details. `company.sample_data.fill(conn, now)` takes no `today`, having no opening balance.
- **The deal picker reads every open deal, page after page** (`finance/crm/queries.ts`), rather than sending what's typed as `q`: the course's `RecordPicker` searches its options in the browser, so giving it every open deal keeps it as copied.
- **A missing quote or deal says "doesn't exist"**, as the spec and this app's other record pages say; the course's tests said "no longer exists".
- **The quote PDFs' recorded pages need the course's versions**: `pypdf` 6.21.4 (added for the tests) and `reportlab` 5.1.0 are locked in `uv.lock`, since 7.3.1 and 5.1.3 read the same PDFs back split into lines differently.
- **Colors on the copied screens:** the preview's sheet uses two new tokens, `--paper` and `--paper-muted`; the design cards' focus is this app's `--focus` ring; the color picker's background is `bg-[transparent]`. Without them Tailwind made no rule, since its theme has only this app's tokens.
- **`DeleteDialog` is split** into the held deal's dialog, the choices, the linked records and the confirm button, to stay within ESLint's complexity of 15.
- **The test-only `DELETE /api/test/products`** empties the quotes and their count first, since the sample quotes' lines hold their products.
- **The Quotes panels** follow this app's linked lists: the deal's name under the number and the value at the end, and New quote as this app's secondary button, with no icon.
- **"Company settings" in the user menu** has a building icon, added to `Icon.tsx`.

**Tests changed from the course's, and why**

- `test_company_settings.py`: 49 of its 65. Left out: the 13 on the opening balance (they come with the books), the 1 on the course's separate shared app (this app is one app), and the 2 checking a quote prefix against invoices' numbers (they come with the invoices). Its people are the stand-in's and its time this app's fixed clock.
- `test_quotes.py`, `test_quote_pdf.py`, `test_quote_invoice_pdfs.py`: on the course's day (`courses_day`), so its dates and recorded pages stay as written. Accepting is checked against this app's move: the value to the cent, the stage change in the activities, the timeline with the deal. A 404 is checked by this app's shape. `test_quote_invoice_pdfs.py` holds the quotes' 5 tests only.
- Vitest: the settings page and its unit tests lose the opening balance; "Last changed by" has no date (R78); the accepted messages show cents; `RecordPicker.test.tsx` stands in for the course's `OrganizationForm`; the New quote dialog's mock is this app's paged list of open deals.
- End to end: `quotes.spec.ts` and `settings.spec.ts` name this app's sample deals, work the sample quotes' figures out from the API (their dates count from today), and check the logo on a quote's preview, with no invoices yet. `delete.spec.ts` uses an organization with no quotes for "Delete everything", ticks Ferrous Works' deal without quotes, and has a new test for R97.

**Not done, or done another way**

- `test_bridge.py` has no new tests: the exact rate is covered by `test_company_settings.py`'s number tests, and the holds on the app by `test_deletes.py`.
- No test loads `shared/` from a fresh import (Risk 5): every backend test run imports it.
- Step 10, by hand in the browser, is left for Deploy's ui-check, with the screenshots before and after.
