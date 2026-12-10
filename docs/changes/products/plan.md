# Plan: Products, and the bridge for the books features

How Products and the bridge in [intent.md](intent.md) get built, as `docs/specs/products.md` (R67–R73), R74 in `design.md` and the area files it touched describe them. The source is the course's `week2day4-end` branch; "copied" below means `git checkout week2day4-end -- <path>` (or `git show` into a new path), then only the edits listed.

The rule for every file: copy it as it is; change it only where it meets this app, and list each change here. Everything the bridge adds is reused by quotes, invoices and bills, so it's built once, here.

## Files that change

### Dependencies

- `frontend/package.json`, `package-lock.json`: `tailwindcss` and `@tailwindcss/vite` (version 4, as the course uses), `lucide-react` and `date-fns`, at the course's versions. `radix-ui`, `zod`, `react-hook-form`, `@hookform/resolvers`, `sonner` and TanStack are already here. `cmdk` is not brought: it served the course's own top-bar search, and this app keeps its own.
- No backend dependency: products need none. (`reportlab` and `pillow` come with quotes, for PDFs.)

### Backend: the bridge (new or added to, under this app's names)

What the course's modules import, given this app's pieces:

- `backend/accountable/db.py` (added to):
  - `TABLE_OPTIONS = {"sqlite_autoincrement": True}`, for the course's tables, so an id is never reused.
  - `utc_now()`, returning `clock.now()`, so the tests' fixed clock applies.
  - `local_today()`, returning `clock.today()`, the person's own today (R56).
  - `reading()` and `writing()`: context managers on the request's engine, with this app's lock rule. `writing()` begins the transaction as `Conn` does for a write (`IMMEDIATE`, so BEGIN IMMEDIATE on SQLite and the advisory lock on Postgres, R3). `reading()` is a plain transaction.
  - The engine comes from a context variable, `current_engine`, set for each request.
- `backend/accountable/main.py`: a middleware, `RequestEngine`, that sets `current_engine` from `app.state.engine` for each HTTP request, beside `RequestTimeZone`. Sync routes run in the thread pool with a copy of the context, so they see it.
- `backend/accountable/api/types.py` (new): the parts of the course's `api.py` its modules use, copied: `Request`, `Name`, `NAME_MESSAGE`, `OptionalText`, `Id`, `PathId`, `QueryId`, `Cents`, `CentsSum`, `MAX_ID`, `MAX_CENTS`, `UtcTime`, `PageOffset`, `Today`, `Now`. Two changes:
  - `FieldError` becomes a subclass of this app's `ValidationFailed`, so it answers in this app's error shape (a 422 with `fields`).
  - `Today` and `Now` depend on `db.local_today` and `db.utc_now` (above).
- `backend/accountable/api/__init__.py`: re-exports those names, so `from accountable import api` then `api.PathId` works, as the course's code writes it.
- `backend/accountable/users.py` (new): the course's `users.py`, cut down to what its modules use:
  - `users` is this app's table (`db.users`);
  - `Person`, `name_of` and `person()` are the course's, reading `display_name`;
  - `teammate()` returns `None` and `add_missing_teammates()` does nothing, so the course's sample data is "Sample data" like the rest (R49), and no made-up person is ever added to the team's `users`.
- `backend/accountable/who.py` (copied): two changes:
  - `_added_by.c.name` and `_changed_by.c.name` read `display_name`;
  - its `UtcTime` comes from `accountable.api`.

  Its replies are `{id, name}`, the shape every record already answers with (R49).
- `backend/accountable/auth/__init__.py`: `CurrentUser = CurrentPerson`, since the course's routes take the signed-in user by that name, and both have `.id`.
- `backend/accountable/sample.py` (copied as it is): the course's sample-data helpers, `moment()` and `put_down_to()`.
- `backend/accountable/schemas.py`: the products' field messages join `MESSAGES` (`unit_price_cents`, `active`). The name's own message, and "Keep the name to 200 characters or fewer", come through as they do for other fields.

### Backend: Products (copied)

- `backend/accountable/products/__init__.py`, `router.py`, `schemas.py`, `tables.py`, `sample_data.py`: copied. Changes:
  - `tables.py`: a `search_name` column, the name folded with this app's `search.fold`, for the top bar's search (R52).
  - `router.py`: `search_name` set wherever `name_key` is set, on add and on a rename (2 places).
  - `router.py`: `APIRouter(prefix="/api/products")`, since this app's routers carry their `/api`.
- Not copied: `products/search.py`. It belongs to the course's search; this app's own search gets a products group (below).
- `backend/accountable/api/__init__.py`: mounts `products.router` behind sign-in, like every router (R47).
- `backend/migrations/versions/0003_products.py` (new): the `products` table as `data-model.md` gives it, with its unique index on `name_key`, its `search_name` index, the foreign keys of `created_by` and `updated_by` to `users`, and `sqlite_autoincrement`. It only adds a table, so code from before it still runs (R2).
- `backend/accountable/seed/load.py`: deletes `products` with the other tables, then calls the course's `products.sample_data.fill(conn, today)`. `counts()` includes products.
- `backend/accountable/api/search.py`: a fourth group, `products`, from active products whose `search_name` holds every word, with `id`, `name` and `unit_price_cents`, at most 5 sorted by name, with its total (R52).

### Frontend: the bridge

The course's screens go under one folder, `frontend/src/finance/`, laid out as the course's `frontend/src/` is (`components/`, `lib/`, `products/`), so their relative imports work unchanged and nothing clashes with this app's `components/DataTable.tsx`, `Icon.tsx` or `lib/theme.ts`.

- `frontend/vite.config.ts`: the `@tailwindcss/vite` plugin.
- `frontend/src/finance/tailwind.css` (new), imported once in `main.tsx`:
  - `@import "tailwindcss/theme"` and `"tailwindcss/utilities"`, with no preflight, so no existing screen's base styles change;
  - `source(none)` with `@source "./"`, so only `finance/` is scanned;
  - an `@theme` that first resets Tailwind's own palette, fonts, radii and shadows (`--color-*: initial` and the like), then gives each name the course uses one of this app's tokens: `page` → `var(--page)`, `panel` → `--panel`, `raised` → `--raised`, `ink` and `midnight` → `--ink`, `muted` → `--ink-muted`, `line` → `--line`, `grid` → `--grid`, `veil` → `--overlay`, `sea-green` → `--sea-green`, `sea-green-text` → `--sea-green-text`, `marigold` and its text, `coral`, `cerulean` → `--cerulean`, `raspberry` and `raspberry-text`, `archived` → `--field-quiet`, the fonts → `--font-sans`, `--font-serif`, `--font-mono`, `shadow-dialog` → `--shadow-dialog`, the radii → this app's 12px panel and 10px control. Any name the products screens use that has no token yet gets one in `tokens.css`, with its light and dark values, and joins the contrast test.
- `frontend/src/finance/lib/api.ts` (rewritten inside, its exports kept): `ApiError` with `kind` (`fields`, `missing`, `connection`, `server`, `signed-out`), `api(path, options)` and `CONNECTION_MESSAGE`, as the course's screens use them, now made through this app's `api()` client, so they get its token, its renewal on a 401, `X-Time-Zone` (R56) and its error shape. The client's `ApiError` maps to the course's `kind` by status: 422 → `fields`, 404 → `missing`, 0 → `connection`, 401 → `signed-out`, anything else → `server`.
- `frontend/src/finance/lib/session.ts` (new, small): `currentSession()`, the one thing `lib/notify.ts` needs, from this app's session.
- Copied as they are: `finance/components/` `Chip`, `DataTable`, `EmptyState`, `Field`, `FormDialog`, `LoadFailed`, `MissingRecord`, `PageHeader`, `RecordLayout`; `finance/lib/` `dates`, `money`, `notify`, `records`, `saveErrors`, `useAddress`, `validate`, `words`, `queryDefaults`. Changes:
  - `RecordLayout`'s added-and-changed line is this app's `AddedBy` (R49), not the course's dated one.
  - `MissingRecord` says "This product doesn't exist", as this app's record pages do.

### Frontend: Products (copied)

- `finance/products/ProductForm.tsx`, `queries.ts`, `pages/Products.tsx`, `pages/Product.tsx`: copied as they are. Not copied: `searchGroups.tsx`, which fed the course's own search.
- `frontend/src/App.tsx`: routes `/products` and `/products/:id`. Both are wide pages beside the Copilot panel, except a product's own page (the record-page rule already covers `/products/:id`).
- `frontend/src/components/TopBar.tsx`: after the five sections, the **Sales** menu (R74), a Radix dropdown like the user menu, in `--raised`, holding Products; a filled pill while a Sales page is open.
- `frontend/src/components/TopSearch.tsx`: the Products group, each with its price in mono (R52, R69), and the label "Search organizations, contacts, deals and products".
- `frontend/src/api/types.ts`, `api/search.ts`: the products group in the search's answer.

### Tests

- `backend/tests/test_products.py`: the course's, copied. Its fixtures (`api`, `make`, `sign_in_as`, `later_as`, and the `NOW` it imports) are added to this app's `conftest.py` in a section of their own, built on `signed_in_client`, the stand-in's people and `fixed_clock`, so its 26 tests run unchanged where possible. Any change to a test is listed in the build's notes, with its reason.
- `backend/tests/test_bridge.py` (new): `reading()` and `writing()` use the request's engine; two writes through `writing()` at once both succeed, one after the other (R3); `Today` and `Now` follow `X-Time-Zone` and the fixed clock; `FieldError` answers in the API's error shape; `who` names people by display name or email; the sample data's products have no person (R49).
- `backend/tests/test_top_search.py` (added to): products found by any part of their name, ignoring case and accents; archived ones left out; at most 5 with their total; the price in cents.
- `backend/tests/test_migrations.py` (added to): `0003_products` runs on a database at `0002`, and the code from before it still runs on the migrated database.
- `backend/tests/test_seed.py` (added to): the seed loads 12 products, 2 archived, and putting the sample data back replaces them.
- `backend/tests/test_speed.py` (added to): the products list with 2,000 products under 1 second.
- `finance/products/*.test.tsx`: the course's three, copied (45 tests), with the course's `test-utils.tsx` copied to `finance/test-utils.tsx` and changed to render with this app's providers and fake sign-in, and its `mockApi` answering in this app's error shape.
- `frontend/src/components/TopBar.test.tsx` (added to): the Sales menu opens with the keyboard, lists Products, opens it, closes with Escape with focus back on its button, and is the filled pill on `/products`.
- `frontend/src/components/TopSearch.test.tsx` (added to): the Products group and its price.
- `frontend/src/finance/lib/api.test.ts` (new): each status maps to its `kind`, a 401 renews once, `X-Time-Zone` is sent.
- `frontend/src/styles/tokens.test.ts` (added to): any token added for the products screens, in both modes; and no file in `finance/` writes a color.
- `e2e/products.spec.ts`: the course's 6, copied, with its `emptyDatabase` and `addProduct` helpers rewritten on this app's `resetData` and API.

### Docs

- `docs/STATUS.md`: what was brought and how, the bridge, and anything left.
- `docs/specs/concerns-and-risks.md`: the two "who" modules and the two tables (Risks 4 and 5), as things to know when changing them.
- The spec, read back against the code at the end (Order of work, step 8).

## Order of work

Each step runs its own tests before the next starts, and `npm run check:quick` passes at the end of each.

1. **The backend bridge.** `db.py`, the middleware, `api/types.py`, `users.py`, `who.py`, `CurrentUser`, `sample.py`, with `test_bridge.py`.
2. **Products in the backend.** Copy the module, the migration, the seed, the field messages and the mount, then the course's `test_products.py` with its fixtures, until it passes. The migration and seed tests.
3. **Products in the search.** Backend group and its tests.
4. **The frontend bridge.** Tailwind with the token theme and no preflight, `finance/lib/api.ts`, `session.ts`, the copied components and libs. Before going on: screenshots of every existing section, in both modes at 1440px, compared before and after, must match.
5. **Products in the frontend.** The screens, the routes, the Sales menu, the search group, `AddedBy` and the "doesn't exist" wording, with the course's Vitest tests and the new ones.
6. **End-to-end.** The course's `products.spec.ts`, adapted.
7. **By hand.** `npm run dev:offline`, light and dark mode, 1440px and 1280px: the Products table, form, page, archiving, the Sales menu and the search; the other sections unchanged.
8. **Finish the build.** Read back `products.md`, R74, and every part of `spec.md`, `search.md`, `api.md`, `data-model.md`, `sample-data.md`, `libraries.md`, `design.md` and `testing.md` this change wrote, against the code; update `STATUS.md`; run `npm run check` until it passes.

## Risks

1. **Tailwind changing the screens that already exist.**
   - No preflight, the scan limited to `finance/`, and the default theme reset, so its CSS holds only the classes the course's screens use.
   - Step 4 compares screenshots of every existing section before and after.
2. **A color written outside the tokens.** The theme maps names to `var(--…)` only, and `tokens.test.ts` scans `finance/` like the rest of `src`.
3. **Two ways to reach the database.** `reading()` and `writing()` sit beside `Conn`.
   - Both use the same engine and the same lock rule, so saves still run one at a time across both (R3). A test makes two writes at once, one through each.
   - Outside a request, `current_engine` is unset and they raise at once, rather than reach a database nobody chose.
4. **Two "who" modules.** `who.py` (the course's) and `people.py` (this app's) write the same columns and answer in the same shape. They're kept apart so the course's code stays as it is; `concerns-and-risks.md` records it, for a later change to merge them if wanted.
5. **Two tables.** The course's `DataTable` (50 rows a page, in the browser) serves the books sections; this app's serves the CRM. The difference is in `products.md`'s Known limits.
6. **Course tests that assume the course's app.** Its teammates, its own clock override (`db.utc_now`) and its error shape.
   - The fixtures map its teammates to the stand-in's people, and `db.utc_now` is a dependency the tests can still override.
   - A test that checks something this app does differently on purpose, such as the dated "added by" line, changes to this app's rule, and the build's notes say which and why.
7. **Postgres.** `name_key`'s unique index, `BigInteger` and `AUTOINCREMENT` behave differently there, and CI has no Postgres. The course measured the key length on Postgres 16; the check by hand against Supabase before the merge (testing.md) adds a product, a taken name and an archive.
8. **Names in the top bar's search.** The new group changes `GET /api/search`'s answer. The Copilot's `search` tool reads only the three groups it knows, so it's unaffected, and its test still passes.

## Proof

- **Backend (pytest):**
  - the course's `test_products.py`, 26 tests: unique names ignoring case, archived ones included, refused by the check and by the index; price limits in cents; archive and restore as changes by the person; a save that alters nothing writes nothing; the 404 for a product that doesn't exist;
  - `test_bridge.py`;
  - search, migration, seed and speed additions.
- **Frontend (Vitest):**
  - the course's 45 products tests: the form's price parsing and errors, the table's Show archived, empty states, search and sorting, Archive and Restore once however quickly pressed, the page;
  - the Sales menu, the search group, the API bridge, the tokens.
- **End-to-end (Playwright):** the course's 6 products tests, adapted.
- **By hand:** step 7, and every existing section looking as it did.
