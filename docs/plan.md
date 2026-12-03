# Plan: building the Accountable MVP

This plan builds what `docs/spec.md` describes, which comes from `docs/intent.md`. The requirement ids (R1–R43) are the spec's. The look is mockup D, in `docs/mockups/d-combined/`. A fresh session should be able to build the MVP from this plan, the spec and the mockup alone.

Checked on this machine on 2026-12-02: Node 26.14.0, npm 11.21.3, uv 0.13.10, Python 3.12.12 through uv, and Google Chrome installed. Library versions and their peer dependencies were checked with `npm view` the same day.

**Decisions to confirm with the owner.** Risks 1 to 6 each make a proposal that fills a gap in the spec. The build follows those proposals unless the owner says otherwise. Once they're agreed, they go into `docs/spec.md` before Phase 2.

## 1. Files that change

Today the repo has only docs. Everything below is new, except the files marked as changed.

### Repo root

| File | What it holds |
|---|---|
| `package.json` | npm workspaces (`frontend`), and these scripts: `dev`, `test`, `test:backend`, `test:frontend`, `test:e2e`, `typecheck` and `seed`. Dev tools: `concurrently` and `@playwright/test`. |
| `package-lock.json` | Created by npm. Versions are pinned through it. |
| `pyproject.toml`, `uv.lock` | The backend's Python project, at the root as the stack asks. It has:<ul><li>Python 3.12, with FastAPI, Uvicorn, Pydantic, `email-validator`, SQLAlchemy and Alembic;</li><li>a dev group with pytest and httpx;</li><li>`[tool.uv] package = false` and pytest's `pythonpath = ["backend"]`, so the code in `backend/` runs without being packaged;</li><li>Uvicorn started with `--app-dir backend --host 127.0.0.1`.</li></ul> |
| `.gitignore` (changed) | Adds `data/`, the folder for the user's database. |

### Backend (`backend/`)

| File | What it holds |
|---|---|
| `backend/accountable/__init__.py` | Package marker. |
| `backend/accountable/config.py` | Settings read from the environment: the database path (`ACCOUNTABLE_DB_PATH`, default `data/accountable.db`), the API port, and the test switch `ACCOUNTABLE_TEST`. |
| `backend/accountable/clock.py` | `today()` and `now()`, using the computer's own time zone. Tests replace them, so dates and "late" checks are fixed. |
| `backend/accountable/db.py` | <ul><li>The engine: SQLite with foreign keys on and WAL mode.</li><li>The SQLAlchemy Core `Table` definitions from spec section 3, plus a `name_key` column on organizations, contacts and deals for sorting (Risk 7).</li><li>Indexes on foreign keys, `stage`, `close_date`, `occurred_at`, `follow_up_date`, `search_text` and `name_key`.</li></ul> |
| `backend/accountable/search.py` | `fold(text)`: lower case with accents removed (NFKD). It fills `search_text` and `name_key`, and folds the user's search the same way. |
| `backend/accountable/money.py` | Converts between dollars and cents. |
| `backend/accountable/schemas.py` | Pydantic models for every request and response, including the error shape `{"error": {"code", "message", "fields"}}`. |
| `backend/accountable/rules/stages.py` | The stage list with default probabilities, and every stage change: probability, close date, stage-change entry, contact becomes a customer, and reopening. Also a deal created at Won or Lost (Risk 3) and a probability typed in the same edit as a stage change (Risk 2). Covers R23–R27 and R31. |
| `backend/accountable/rules/ordering.py` | Card positions: the halfway point between neighbours, the top of a column, and renumbering a column when gaps get too small. |
| `backend/accountable/rules/deletes.py` | What a delete affects (`links`), and carrying out `all`, `only` and `some` in one transaction, including Concerns 1 and 2. Covers R33–R35. |
| `backend/accountable/rules/timeline.py` | Timelines for contacts and deals, the "Show deal activity" filter, and recent activity. |
| `backend/accountable/rules/dashboard.py` | Every dashboard figure for a range, with zero-filled months and no division by zero (Risk 13). Covers R36–R39, and the funnel from Concern 6 and Risk 1. |
| `backend/accountable/api/__init__.py` | Mounts the routers. |
| `backend/accountable/api/organizations.py`, `contacts.py`, `deals.py`, `pipeline.py`, `activities.py`, `deletes.py`, `dashboard.py`, `settings.py`, `stages.py` | One router per area: the endpoints in spec section 4, plus `GET /api/stages` (Risk 2) and a `stage` filter on `GET /api/deals` (Risk 4). Routers stay thin and call `rules/`. |
| `backend/accountable/api/testing.py` | `POST /api/test/reset`, mounted only when `ACCOUNTABLE_TEST=1`, so end-to-end tests can start each file from fresh sample data. |
| `backend/accountable/main.py` | The FastAPI app. On start it creates or migrates the database and loads the sample data when the database is new (R2). It turns errors into the error shape. |
| `backend/accountable/seed/sample_data.py` | The sample data from spec section 7, with dates as day offsets from the day of seeding and a full stage history for every deal. |
| `backend/accountable/seed/load.py` | Empties every table and loads the sample data in one transaction, without deleting the database file (Risk 12). Used by first start, `npm run seed` and tests. |
| `backend/accountable/seed/__main__.py` | The `npm run seed` command. It asks the user to type `yes`, then replaces all data (R4). `--yes` skips the question, for tests. |
| `backend/accountable/seed/volume.py` | Fills a separate database file with the R42 volumes (5,000 contacts, 5,000 deals and 20,000 activities), for the speed test and for trying the app at that size (Risk 8). It refuses to write to `data/accountable.db`. |
| `backend/alembic.ini`, `backend/migrations/env.py`, `backend/migrations/versions/0001_initial.py` | Alembic in batch mode for SQLite, and the first migration, which creates every table. |
| `backend/tests/conftest.py` | For each test: a new temporary database built through the Alembic migration, a fixed `today()` and a test client. Also small builders for organizations, contacts, deals and activities. |
| `backend/tests/test_*.py` | The backend unit tests listed in Proof. |

### Frontend (`frontend/`)

| File | What it holds |
|---|---|
| `frontend/package.json` | <ul><li>React 19, React Router 8, TanStack Query 5 and TanStack Table 9.</li><li>`@dnd-kit/core` and `@dnd-kit/sortable`.</li><li>Recharts 3 with `react-is`, which Recharts lists as a peer dependency.</li><li>React Hook Form with `@hookform/resolvers` and Zod 4.</li><li>`radix-ui`, Sonner, and `@fontsource/instrument-sans`, `@fontsource/instrument-serif` and `@fontsource/jetbrains-mono`.</li><li>Dev: Vite 8 with `@vitejs/plugin-react`, TypeScript, Vitest 5, Testing Library and jsdom.</li></ul> |
| `frontend/index.html`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/vitest.config.ts` | Vite setup. `/api` is forwarded to the backend, and the ports come from `ACCOUNTABLE_WEB_PORT` and `ACCOUNTABLE_API_PORT`. Vite listens on localhost only. |
| `frontend/src/main.tsx`, `frontend/src/App.tsx` | Fonts, providers (Query and toasts), and the routes for the five sections and three record pages. |
| `frontend/src/styles/tokens.css`, `frontend/src/styles/app.css` | The design tokens from spec section 5 as CSS custom properties, then the layout and components, following `docs/mockups/d-combined/combined.css`. |
| `frontend/src/lib/format.ts` | Every date, money and percent format, using `Intl` with `en-US` (R40). |
| `frontend/src/lib/stages.ts` | Stage colors and display order. Names and probabilities come from `GET /api/stages`. |
| `frontend/src/lib/sentences.ts` | Writes the text of stage-change and status-change entries from their stored data (R41). |
| `frontend/src/api/client.ts`, `frontend/src/api/hooks.ts`, `frontend/src/api/types.ts` | A fetch wrapper that reads the error shape, and the TanStack Query hooks and types for each endpoint. |
| `frontend/src/components/TopBar.tsx` | The wordmark and the five sections as pills. |
| `frontend/src/components/DataTable.tsx` | One table built on TanStack Table, with search (waiting 200ms after typing stops), sorting by heading, paging of 25, empty states, and Edit and Delete buttons (R7, R8, R11). Searching, sorting and paging happen on the server. |
| `frontend/src/components/DeleteDialog.tsx` | The delete dialog, with its choices and checklist (R33–R35). |
| `frontend/src/components/forms/OrganizationForm.tsx`, `ContactForm.tsx`, `DealForm.tsx`, `ActivityForm.tsx` | Forms in Radix dialogs. Their Zod checks match the backend's, and errors show beside each field (R12–R15, R20, R21). |
| `frontend/src/components/Timeline.tsx` | Timeline entries, with Edit and Delete on notes, calls and emails (R17–R19). |
| `frontend/src/components/Badge.tsx`, `StagePill.tsx`, `StatusPill.tsx`, `Money.tsx` | Small shared pieces. |
| `frontend/src/pages/DashboardPage.tsx` | The dashboard (R36–R39). |
| `frontend/src/pages/dashboard/HeroPanel.tsx`, `RevenueLine.tsx`, `PipelineStack.tsx`, `Funnel.tsx`, `WonLostBars.tsx`, `FollowUps.tsx`, `RecentActivity.tsx`, `RangePicker.tsx` | The dashboard's panels and charts, as in mockup D. |
| `frontend/src/pages/OrganizationsPage.tsx`, `ContactsPage.tsx`, `DealsPage.tsx` | The three tables. Contacts has the status filter (R9). Deals has the Late badge (R10) and a stage filter (Risk 4). |
| `frontend/src/pages/OrganizationPage.tsx`, `ContactPage.tsx`, `DealPage.tsx` | The record pages (R16–R18). |
| `frontend/src/pages/PipelinePage.tsx` | The board. |
| `frontend/src/pages/pipeline/Board.tsx`, `Column.tsx`, `DealCard.tsx`, `useMoveDeal.ts` | <ul><li>Dragging between and within columns, by mouse and keyboard.</li><li>Clicking a card opens its deal.</li><li>Board search, and totals that update at once.</li><li>Rollback when saving fails.</li></ul> Covers R28–R32 and R43. |
| `frontend/src/**/*.test.ts(x)` | The frontend unit tests listed in Proof, beside the code they test. |

### End-to-end (`e2e/`)

| File | What it holds |
|---|---|
| `e2e/playwright.config.ts` | <ul><li>Uses the installed Chrome (`channel: "chrome"`), so no browser download is needed.</li><li>Runs one worker.</li><li>Starts its own backend and frontend on ports 8100 and 5180, with `reuseExistingServer: false`, so it never talks to the user's running app.</li><li>Gives the backend a temporary database and `ACCOUNTABLE_TEST=1`.</li></ul> |
| `e2e/fixtures.ts` | Resets the sample data before each test file, and fails any test that writes an error to the browser console. |
| `e2e/drag.ts` | Drags a card with small mouse moves, which dnd-kit needs (Risk 10). |
| `e2e/*.spec.ts` | The end-to-end tests listed in Proof. |

### Docs

| File | Change |
|---|---|
| `docs/STATUS.md` (changed) | After each phase: what works. From Phase 1 on, also how to install, run, reset and test. |
| `docs/spec.md` (changed) | Before Phase 2, the decisions from Risks 1 to 6 once the owner agrees, along with three additions: `GET /api/stages`, the `stage` filter on deals, and `name_key`. |

## 2. Order of work

Seven phases. Each one ends with the same steps:

- `npm run typecheck` and `npm test` pass;
- a line is added to `docs/STATUS.md`;
- a commit is made.

That way the build can stop and pick up again at any phase. Tests are written alongside the code in the same phase, never left for the end.

### Phase 1: Skeleton

1. Add the root `package.json` with workspaces and scripts, `pyproject.toml`, and the Vite, React and TypeScript app in `frontend/`.
2. Build a FastAPI app with `GET /api/health`, and a frontend page that calls it through the Vite proxy.
3. Make `npm run dev` start both with `concurrently`, using `uv run uvicorn`. The first time, `uv run` installs the Python packages by itself, so setup is `npm install` and nothing else.
4. Make `npm test` run pytest, then Vitest, then Playwright. Each gets one trivial test, including a Playwright test that opens the page with no console errors. *Changed after the build, at the owner's request (2026-12-02):* `npm test` runs all three even when one fails, prints a summary, and exits with 1 if any failed (`scripts/test.mjs`). Vitest and Playwright fail on a leftover `.only`.
5. Add the design tokens, the `@fontsource` fonts and the top bar, with empty pages for the five sections.

**Done when:**

- after a fresh clone, `npm install` then `npm run dev` shows the top bar at http://localhost:5173, with the fonts loaded and nothing fetched from the internet;
- `npm test` passes.

### Phase 2: Data, rules and sample data (backend only)

1. Add the tables, the first Alembic migration, the database created on first start, and `clock.py`, `search.py` and `money.py`.
2. Write `rules/stages.py`, `rules/ordering.py`, `rules/deletes.py` and `rules/timeline.py`, with their unit tests written first.
3. Write the sample data, `npm run seed` with its "yes" prompt, and `seed/volume.py`.
4. Write the first part of `rules/dashboard.py`: revenue, deals won, win rate and the monthly series. Test it against small hand-made data, including an empty database.

**Done when:**

- the backend tests cover R23–R27 and R33–R35, and Risks 1 to 3;
- `npm run seed` loads the sample data with 3 or 4 late deals, 5 overdue follow-ups and 6 due in the next two weeks.

### Phase 3: API

1. Add the endpoints in spec section 4, plus `GET /api/stages` and the `stage` filter on deals. The server does the searching, sorting and paging, and every error uses the error shape.
2. Finish the dashboard: the funnel, the pipeline figures, follow-ups, recent activity and the remembered range.
3. Add `POST /api/test/reset`, behind `ACCOUNTABLE_TEST`.
4. Write an API test for every endpoint, including validation errors.
5. Write the speed test for R42, using `seed/volume.py`.

**Done when:**

- every endpoint has tests;
- the speed test passes with 5,000 contacts, 5,000 deals and 20,000 activities.

### Phase 4: Tables, forms, record pages and delete

1. Add `format.ts`, `sentences.ts` and the API client, with their unit tests.
2. Build `DataTable` and the Organizations, Contacts and Deals pages, with search, sort, paging, empty states, the status and stage filters, and the Late badge.
3. Build the four forms, with errors beside each field.
4. Build the three record pages, the timeline, and Log activity with its "Also show on the contact's timeline" box. Add the "Show deal activity" switch.
5. Build the delete dialog with its three choices, and the toasts.
6. Write the end-to-end tests for success criteria 2, 3 and 5. The dashboard parts of criterion 5 wait for Phase 6.

### Phase 5: Pipeline

1. **First, check the board at full size** (Risk 8). Load the R42 volume database and render a plain board of cards with dnd-kit. Measure how long the page takes to load and how a drag feels. If it lags, stop and bring the owner the measurements and the options before going on.
2. Build the board, columns and cards as in mockup D:
   - the header boxes and the column figures;
   - the probability bar and late cards;
   - the closed columns, showing the last 90 days.
3. Add dragging between and within columns, by mouse and by keyboard. The other cards slide aside, and nothing ever shows an empty box. A click without a drag opens the deal.
4. Update the totals at once with an optimistic update. If the save fails, put the card back and show the error (R32).
5. Add "Add deal" in each column, board search (R43), and "View all in Deals", which opens Deals filtered to that stage.
6. Write the end-to-end tests for success criterion 4.

### Phase 6: Dashboard

1. Build the hero panel, with a greeting that follows the time of day. Add the range picker, and the revenue line with the current month dashed.
2. Build the stacked pipeline bar, the stepped funnel, and the won and lost bars. Each chart has a legend, direct labels, tooltips and a summary for screen readers.
3. Build follow-ups with Mark done and "Show all", which expands the list in place. Then build recent activity.
4. Every panel has an empty state, for a database with nothing in it.
5. Write the end-to-end tests for success criteria 1 and 6, plus the dashboard parts of criterion 5.

### Phase 7: Finish

1. Take Playwright screenshots of the dashboard and pipeline at 1440px, and compare them with `docs/mockups/d-combined/*.png`. Fix the differences that matter: spacing, colors, type and alignment.
2. Do a keyboard and contrast pass on every screen, against the Accessibility section of the spec.
3. Try the whole app with the R42 volume database, and note any slow screen in STATUS.md.
4. Write in `docs/STATUS.md` how to install, run, reset and test.
5. Hand over to the owner for success criterion 8: using the app end to end in a real browser.

## 3. Risks

Each risk says what could go wrong, the evidence where there is some, and what the plan does about it. Risks 1 to 6 are gaps in the spec, each with a proposal for the owner.

### Gaps in the spec (proposals for the owner)

1. **The funnel and deals that skipped a stage.** Concern 6 counts "deals that ever reached each stage". A deal added straight into Proposal never passed through New, so a strict count could make a later stage bigger than an earlier one, and the funnel would no longer narrow.
   *Proposal:* a deal counts at every open stage up to the furthest it reached. Won counts only won deals. A lost deal counts up to the stage it was lost from. So the funnel always narrows.
2. **Probability in the edit form.** R23 says a change of stage sets the default probability. But if the user changes the stage and types a probability in the same edit, the spec doesn't say which one wins. The spec also says the frontend never works out a probability, yet the form has to show the new stage's default.
   *Proposal:*
   - `GET /api/stages` returns each stage's name and default probability.
   - When the stage changes in the form, the probability field fills with that default, and the user can still change it.
   - If a request changes the stage and sends a probability different from the deal's old one, the typed probability is kept. Otherwise the default applies.
   - For Won and Lost the field is locked at 100% and 0%.
3. **A deal created at Won or Lost.** R25 and R26 cover a deal that moves to Won or Lost, but not one created there, from the Won column's "Add deal" or the Deals table.
   *Proposal:* treat it like a move. With no close date given, it gets today's date. Won makes the main contact a customer. The timeline gets one entry, "Created in Won", stored as data like a stage change.
4. **"View all in Deals" needs a stage filter.** Concern 5 links the Won and Lost columns to the Deals table, but that table has no way to show only Won or only Lost.
   *Proposal:* add a stage filter to the Deals table, like the status filter on Contacts. The link opens Deals with that stage chosen.
5. **The one command needs an install first.** Success criterion 1 asks for one documented command. Node packages have to be installed once before `npm run dev` can run.
   *Proposal:* the first time, run `npm install`. After that, `npm run dev` is the only command. `uv run` installs the Python packages by itself on first use. That one-time step needs the internet, and the app never needs it afterwards. STATUS.md shows both steps.
6. **Clicking a card.** The spec doesn't say what clicking a pipeline card does.
   *Proposal:* a click opens the deal's page. A drag only starts after the pointer moves 6px, so a click and a drag are never confused.

### Technical risks

7. **Sorting text in SQLite.** By default, SQLite sorts text by its bytes. So "zeta" would come after "Zulu", and "Álvaro" after both.
   *Plan:* sort names on a folded `name_key` column, filled by `fold()`. A sort by organization on Contacts and Deals joins to the organization's `name_key`. The same approach will carry over to Postgres later.
8. **The board at R42 size.** Concern 5 keeps every open deal on the board. With 5,000 deals that can mean thousands of cards. dnd-kit measures every droppable item during a drag, and React draws every card, so dragging may lag. That would break R42.
   *Plan:* measure it at the start of Phase 5 with the volume database, before building the rest of the board. If it lags, bring the owner the numbers and two options: draw only the cards on screen (virtual lists), or show the first 50 cards in each column with "Show more". No silent change to Concern 5.
9. **Library versions newer than the builder may know.** TanStack Table 9.0.0 came out on 2026-08-04, and React Router 8.0.0 on 2026-06-17. Vite 8, Vitest 5, Zod 4 and TypeScript 7 are also current majors. Their APIs differ from older versions that are better known.
   *Plan:* before using each library, read the docs and changelog for the version installed. Don't write code from memory of an older API. Every peer range was checked: all accept React 19.3.1. Recharts also needs `react-is` installed. If a major version won't work, drop back one major version (for example TanStack Table 8.21.3) and record it in STATUS.md.
10. **dnd-kit's stable packages, and dragging in tests.** `@dnd-kit/core` 6.3.1 was last published on 2024-12-05, and `@dnd-kit/sortable` 10.0.0 on 2024-12-04. The newer `@dnd-kit/react` is still 0.5.3. Also, the pointer sensor waits for a short movement, so a single jump in Playwright may never start a drag.
    *Plan:* use `core` and `sortable`, which are widely used and accept React 16.8 or later. If they fail with React 19, stop and ask before switching. `e2e/drag.ts` presses, moves in small steps, then releases, and one test drags with the keyboard.
11. **Totals that change before the save.** The totals must change "as soon as the card moves", but saving takes a round trip.
    *Plan:* use TanStack Query's optimistic update with a saved snapshot. On error, restore the snapshot and show a toast. A Vitest test covers the rollback, and an end-to-end test forces a failed save with `page.route`.
12. **Reset while the app is running, and Windows.** Deleting an open database file fails on Windows. Paths, quoting and the "yes" prompt also differ between systems.
    *Plan:*
    - The seed empties and refills the tables in one transaction and never deletes the file. A test runs it while another connection is open.
    - Scripts are plain `npm`, `uv` or `node` commands, with no shell syntax.
    - Paths are built with `pathlib`, and the prompt uses `input()`.
    - This machine can't test Windows, and STATUS.md will say so.
13. **Division by zero and empty months on the dashboard.** These figures can divide by zero:
    - the win rate, when there are no closed deals;
    - the change from the previous period, when that period is 0;
    - the funnel's "carried on", when a step is empty.

    Also, a month with no wins would be missing from the series.
    *Plan:* the API sends `null` for a figure it can't work out, and the screen shows "–". Every month in the range is listed, with 0 where nothing happened. Tests cover an empty database and a zero previous period.
14. **"Today" depends on the clock and the time zone.** Late deals, overdue follow-ups, the close date on Won and the ranges all depend on today's date, and UTC disagrees with local time near midnight.
    *Plan:* "today" comes from `clock.py`, in the computer's time zone. Times are stored in UTC. Unit tests fix the clock. End-to-end tests check what the sample data guarantees, such as 3 or 4 Late badges, rather than exact dates.
15. **Search across linked names.** The Deals table and board search also match the organization's and contact's names, and Contacts matches its organization's name. If these were copied into the record's own `search_text`, a rename would leave them out of date.
    *Plan:* each table's `search_text` holds only its own fields, and searches join the linked tables.
16. **Delete everything on an organization reaches beyond it.** Its contacts may be the main contact of deals at other organizations.
    *Plan:* those deals are kept, with no main contact. The dialog lists them as "will lose their main contact", and a test covers it.
17. **Card order.** Positions halve their gap on every drop, so after many drops in the same place two cards can tie.
    *Plan:* renumber the column in the same transaction when a gap falls below 1e-6. A unit test drops 60 cards into the same spot.
18. **Money and rounding.** Browser numbers aren't exact; 0.1 + 0.2 is not 0.3.
    *Plan:* the API sends and receives whole cents (`value_cents`). Only `format.ts` and the deal form convert to and from dollars, and `money.py` refuses more than two decimal places.
19. **SQLite limits.** ALTER TABLE is limited, and only one writer works at a time.
    *Plan:* Alembic in batch mode, WAL mode, and one short transaction per request. The speed test checks R42.
20. **No sign-in, so the data must stay on this computer.** A server listening on every network address would show the data to anyone on the same Wi-Fi.
    *Plan:* Uvicorn and Vite listen on 127.0.0.1 only. A backend test checks the dev command's host. *Added after the review (2026-12-03):* the API also answers only requests made to `127.0.0.1` or `localhost`, so a page on another site can't reach it by pointing its own domain at this computer (DNS rebinding). `test_security.py` checks it.
21. **Tests touching the user's data, or each other's.**
    *Plan:* Playwright starts its own servers on their own ports, with a temporary database, so it never opens `data/accountable.db`. It runs one worker, and each file starts with `/api/test/reset`. That endpoint exists only with `ACCOUNTABLE_TEST=1`, and a backend test proves it returns 404 without it. Running tests in parallel can come later, as the course suggests.
22. **The dashed current month in Recharts.** Recharts gives each line one dash style.
    *Plan:* use two series that share the previous month's point: one solid, and one dashed for the current month.
23. **Mockup D uses made-up figures.** The real numbers come from the sample data. The screens will match the mockup in layout and style, not number for number.
24. **Scope.** R6 lists what is out of scope. Anything else that comes up during the build goes into STATUS.md as an idea, not into the code.

## 4. Proof

The MVP is proven when all of these are true:

- `npm run typecheck` and `npm test` pass;
- the Phase 7 screenshots match mockup D;
- the owner has used the app end to end (success criterion 8).

Each test names the requirement or risk it proves.

### Backend unit tests (pytest, `backend/tests/`)

| File | What it proves |
|---|---|
| `test_search.py` | `fold("México")` is `"mexico"`. Searching "mexico" finds México in organizations, contacts and deals, including through a deal's organization and contact. Renaming an organization changes what finds its deals (R7, Risk 15). |
| `test_sorting.py` | Names sort ignoring case and accents: "Álvaro", "beta", "Zulu". Sorting by organization works on Contacts and Deals, both ways (R7, Risk 7). |
| `test_money.py` | Dollars to cents and back, and more than two decimals refused (R14, Risk 18). |
| `test_validation.py` | <ul><li>Required fields for each record.</li><li>Invalid emails, values below 0, and probabilities outside 0–100.</li><li>Every error names its field.</li><li>A deal with no organization can't be saved again until it has one.</li></ul> Covers R12–R15 and Concern 1. |
| `test_stages.py` | <ul><li>Default probabilities, and a hand-set probability kept until the stage changes.</li><li>A stage and probability changed in the same edit.</li><li>Won and Lost always at 100% and 0%.</li><li>A stage-change entry, with from and to, after a move or an edit.</li><li>Won or Lost sets the close date to today.</li><li>Won makes the main contact a customer and adds a status-change entry, only if they weren't one already.</li><li>Reopening keeps the close date and the customer status.</li><li>A deal created at Won or Lost.</li><li>An edit that changes the stage sends the deal to the top of its new column.</li></ul> Covers R23–R27, R31, R41 and Risks 2 and 3. |
| `test_ordering.py` | Dropping between two cards, at the top, at the bottom and into an empty column. A move to another column. 60 drops into one spot keep their order (R29, Risk 17). |
| `test_timeline.py` | <ul><li>Newest first.</li><li>A deal activity is on the contact's timeline when its box was ticked, and not when it wasn't.</li><li>"Show deal activity" off hides it.</li><li>Changing a deal's main contact leaves past activities where they were.</li></ul> Covers R17–R21. |
| `test_deletes.py` | For each kind of record:<ul><li>`links` lists the right records.</li><li>"Delete everything" removes them all, including the activities of an organization's contacts and deals.</li><li>A deal at another organization whose main contact was deleted is kept, with no main contact.</li><li>"Delete only" unlinks the linked records, leaving deals with "No organization".</li><li>"Some" deletes only the ticked ones.</li><li>Activities left with no link are deleted and counted.</li><li>Stage-change and status-change entries always go with their record.</li><li>A failure part way through rolls back the whole delete.</li></ul> Covers R33–R35, Concerns 1 and 2, and Risk 16. |
| `test_dashboard.py` | For each range (3, 6 and 12 months and this year), on hand-made data with known answers:<ul><li>revenue won, deals won and win rate;</li><li>the change from the previous period;</li><li>the monthly series, with empty months as 0;</li><li>the funnel, including deals that skipped a stage.</li></ul>Also, regardless of range:<ul><li>the open pipeline's value and expected revenue;</li><li>follow-ups, overdue first then by date, with done ones left out;</li><li>the last 10 recent activities.</li></ul>Edge cases: "This year" in January has one month, and an empty database or a zero previous period gives `null`, not an error. Covers R36–R39 and Risks 1 and 13. |
| `test_api.py` | <ul><li>Every endpoint: status codes, the error shape, searching, sorting both ways and paging.</li><li>`/api/pipeline` returns every open deal, but only the last 90 days of Won and Lost, with totals.</li><li>`/api/stages`, and the `stage` filter on deals.</li><li>The range setting is remembered.</li><li>`/api/test/reset` returns 404 without `ACCOUNTABLE_TEST`.</li></ul> Covers R5, R7, R28 and R36, and Risks 2 and 4. |
| `test_seed.py` | <ul><li>Every kind of record, stage and status is present.</li><li>3 or 4 late deals, 5 overdue follow-ups and 6 due within two weeks.</li><li>Won and lost deals in each of the last 12 months, and a stage history for every deal.</li><li>Seeding twice gives the same counts.</li><li>The command, run as a real process, does nothing unless the answer is `yes`.</li><li>It works while another connection has the database open.</li><li>`volume.py` refuses the user's database.</li></ul> Covers R2, R4, section 7 and Risk 12. |
| `test_startup.py` | <ul><li>A new database file is created and filled on first start, and an existing one is left as it is.</li><li>A change made through the API is still there after the app is started again on the same file.</li><li>The dev command listens on 127.0.0.1.</li></ul> Covers R2, R3 and Risk 20. |
| `test_speed.py` | With 5,000 contacts, 5,000 deals and 20,000 activities, each of these answers in under 1 second, taking the median of 5 runs: list, search and sort on each table, `/api/pipeline`, `/api/dashboard` and `/api/deals/{id}/move` (R42). |

### Frontend unit tests (Vitest, beside the code)

| File | What it proves |
|---|---|
| `lib/format.test.ts` | "Dec 2, 2026", "Dec 2, 2026, 3:30 PM", "$1,234,567.50", "$1.2M", "25%", and "–" for a missing figure. Whole dollars in tables, and cents on record pages (R40, Risk 13). |
| `lib/sentences.test.ts` | "Moved from Proposal to Negotiation", "Created in Won" and "Became a customer: [deal] won", written from stored data (R24, R26, R41, Risk 3). |
| `api/client.test.ts` | An API error becomes a message plus an error for each field. |
| `components/DataTable.test.tsx` | <ul><li>Typing searches, after the pause.</li><li>Clicking a heading sorts, and a second click reverses it.</li><li>Paging.</li><li>The empty state, and "no results" with a way to clear the search.</li></ul> Covers R7 and R11. |
| `components/forms/*.test.tsx` | <ul><li>Required-field and email errors show beside the field and keep what was typed.</li><li>The deal form opened from a column has that stage set.</li><li>Changing the stage fills its default probability, which stays editable.</li><li>Won and Lost lock the probability.</li><li>A deal with "No organization" asks for one.</li><li>The activity form shows "Also show on the contact's timeline", ticked, only for a deal with a main contact.</li></ul> Covers R12–R15, R21, R30, Concern 1 and Risk 2. |
| `components/DeleteDialog.test.tsx` | <ul><li>With no links: Delete and Cancel.</li><li>With links: the list grouped by kind, the three choices and an unticked checklist.</li><li>The notes about activities that will go too, and deals that will lose their main contact.</li><li>The confirm button names the action.</li><li>Escape closes the dialog, and focus goes back to the button that opened it.</li></ul> Covers R33, R35 and Risk 16. |
| `pages/dashboard/RangePicker.test.tsx` | Four choices, 6 months picked by default, and choosing one saves it (R36). |
| `pages/dashboard/*.test.tsx` | Each panel shows its empty state with no data, and "–" for a missing figure (Risk 13). |
| `pages/pipeline/useMoveDeal.test.ts` | Totals change at once on a move, and a failed save restores the board and shows the error (R28, R32, Risk 11). |
| `pages/pipeline/Board.test.tsx` | Board search hides cards that don't match but keeps the totals. Late cards show the Late badge and "Was due" (R10, R43). |

### End-to-end tests (Playwright, `e2e/`, in the installed Chrome)

Each file starts from fresh sample data, and every test fails if the browser console shows an error.

| File | Intent criterion | What it does |
|---|---|---|
| `start.spec.ts` | 1 | Opens the app on the dashboard, with sample data in every section. Visits all five sections with no console errors. Checks the fonts load from the app, not the internet. |
| `tables.spec.ts` | 2 | For organizations, contacts and deals: add, find by search (including "mexico" for "México"), sort both ways, edit, and check each change is still there after a refresh. Restarts and `npm run seed` are proven in `test_startup.py` and `test_seed.py`. |
| `delete.spec.ts` | 2 | Tries "Delete everything", "Delete only this record" and "Choose which to delete" on an organization with contacts and deals, and checks the tables afterwards. Cancel changes nothing. A kept deal shows "No organization". |
| `contacts.spec.ts` | 3 | The status filter, and each record page showing its linked records. |
| `pipeline.spec.ts` | 4 | <ul><li>Drag a deal to another column. Its stage and probability change on the board and in the Deals table, and the totals change before the save returns.</li><li>Drag within a column, refresh, and the card stays.</li><li>Drag with the keyboard, and cancel a drag with Escape.</li><li>Drag to Won: the close date becomes today, and the contact becomes a customer.</li><li>Add deal in a column.</li><li>Late cards stand out.</li><li>Clicking a card opens its deal.</li><li>"View all in Deals" opens Deals filtered to Won.</li><li>A failed save puts the card back.</li></ul> |
| `timeline.spec.ts` | 5 | <ul><li>Log a note with a follow-up on a deal: it shows on the deal and on the contact, and the switch hides it.</li><li>Unticking the box keeps it on the deal only.</li><li>Stage changes appear, newest first.</li></ul> |
| `dashboard.spec.ts` | 5, 6 | <ul><li>For each range, the figures on screen match `/api/dashboard`.</li><li>Winning a deal raises revenue won.</li><li>A new follow-up appears, and Mark done removes it.</li><li>The range is remembered after a refresh.</li><li>Each chart has a tooltip and a screen reader summary.</li></ul> |

### Checks that aren't tests

- **Mockup comparison** (success criterion 7): Phase 7's screenshots of the dashboard and pipeline beside `docs/mockups/d-combined/`. Each difference is fixed or listed in STATUS.md.
- **Full size in the browser** (R42): the board measured in Phase 5, and the whole app tried in Phase 7, with the volume database.
- **Accessibility pass:** every screen used with the keyboard only, with focus always visible, and the contrast of every text color checked against the token table.
- **The owner's own run** (success criterion 8): the owner uses every section and action in a real browser, the way a salesperson would. This is the last step, and passing tests don't replace it.
