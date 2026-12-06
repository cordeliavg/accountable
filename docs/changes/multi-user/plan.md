# Plan: sign-in, search and a user menu

How the `multi-user` change gets built. What it builds is in [intent.md](intent.md) and in the spec as it will be once this merges: [spec.md](../../spec.md), with the new area files [People and sign-in](../../specs/accounts.md) (R46–R51) and [Search](../../specs/search.md) (R52), and R1–R5 and R53–R56 in [Platform](../../specs/platform.md). Where this plan and the spec disagree, the spec wins, and the plan is fixed.

## Files that change

The work is split into nine parts. Each file belongs to exactly one part, and only that part edits it, so each part can be built by a different agent without two of them editing the same file. A part can have work in more than one phase.

Some changes are needed in a file that belongs to another part. The file's owner makes those changes, at the phase given, and they're listed under each part as "For other parts". The parts meet only through the contracts listed after them, which are fixed before phase 1 starts.

A part's new styles go in a CSS file of its own, imported by its component, so no two parts edit `app.css`.

### Part 1: Database and platform (backend, scripts, deploy)

| File | Change |
|---|---|
| `pyproject.toml`, `uv.lock` | Add `psycopg[binary]` and `PyJWT[crypto]` (see "New packages" below) |
| `frontend/package.json`, `package-lock.json` | Add `@supabase/supabase-js` to the frontend workspace. Part 1 installs every new package at the start of phase 1, so only one part touches the lockfiles. |
| `package.json` (root) | `dev` and `seed` load `.env` first, `dev:offline` (R55), `build` (builds the frontend), `start` (the one server, R54) |
| `scripts/with-env.mjs` (new) | Loads `.env` with Node's own `process.loadEnvFile` when the file exists, then runs the command it's given. Python then reads only `os.environ`, so no dotenv package is needed. |
| `scripts/dev-offline.mjs` (new) | `npm run dev:offline`: deletes and recreates its own SQLite file, then starts the API on 8190 and the web app on 5190 in test mode, with `SUPABASE_URL` set to the web app's own address and a made-up publishable key (R55) |
| `render.yaml` (new) | One free web service. The build installs the Python and Node packages and runs `npm run build`, and the service starts with `npm start`. The health check is `/api/health`, and the three settings are listed with `sync: false` (R54). |
| `.env.example` (new) | The three settings with placeholders, including the session pooler's address format (R53) |
| `backend/accountable/config.py` | `Settings` per the contract below. Reads the environment only. Names the first missing setting ("Accountable needs DATABASE_URL in .env. See .env.example."), and in test mode refuses a `DATABASE_URL` that isn't SQLite (R53, R55). |
| `backend/accountable/db.py` | The `users` and `user_settings` tables, `created_by` and `updated_by` on the four record tables, and `updated_at` on activities. `make_engine(url)` builds the engine for SQLite and Postgres, turning `postgresql://` into the psycopg driver, with a small pool. The write lock still comes from the `IMMEDIATE` option: `BEGIN IMMEDIATE` on SQLite, and `pg_advisory_xact_lock` on Postgres, taken through SQLAlchemy's `func`, not raw SQL (R3). |
| `backend/migrations/versions/0002_people.py` (new) | Creates `users` and `user_settings`. Adds nullable `created_by` and `updated_by` columns, and an `activities.updated_at` filled from `created_at`, so code from before still inserts. On Postgres only, it turns on Row Level Security for every table. It has a downgrade. |
| `backend/migrations/env.py` | Builds its engine from `database_url` |
| `backend/accountable/migrate.py` | Runs the migrations under a lock (a session advisory lock on Postgres), and says whether the tables were created from nothing, that is, whether there was no Alembic revision before (R2) |
| `backend/accountable/clock.py` | The request's time zone is kept in a context variable. `today()` and `start_of_day_utc()` use it, with UTC when there's none. Callers don't change (R56). |
| `backend/accountable/main.py` | Loads the sample data when `migrate` says the tables are new. A small middleware reads `X-Time-Zone` into `clock`. The host check also accepts `RENDER_EXTERNAL_HOSTNAME`. `/api/health` answers `{"ok": true}`. When `frontend/dist` exists, it serves the built frontend, sending `index.html` for any other path that isn't a file. |
| `backend/accountable/serve.py` | Listens on 0.0.0.0 only when `RENDER` is set, on `PORT` when given. In test mode it prints the stand-in's people (from Part 2). |
| `backend/accountable/seed/__main__.py` | Names the database. Confirmation is the project ref on Supabase and `yes` on SQLite, and `--yes` is refused unless the database is SQLite (R4). |
| `backend/accountable/seed/load.py` | Leaves `users` and `user_settings` alone. Sample rows have no person. |
| `backend/accountable/seed/volume.py` | Writes only to its own SQLite file, never to `DATABASE_URL` |
| `backend/tests/test_startup.py`, `test_seed.py`, `test_concurrency.py`, `test_security.py`, `test_health.py` | Updated for the above (see Proof) |
| `backend/tests/test_config.py`, `test_clock.py`, `test_migrations.py`, `test_serving.py` (new) | See Proof |

**New packages**, which the intent asks the plan to justify:

- `psycopg[binary]`. SQLAlchemy can't reach Postgres without a driver, and psycopg 3 is the one SQLAlchemy 2 recommends. The `binary` extra brings its own libpq, so Render and the laptops need nothing installed.
- `PyJWT[crypto]`. Checking a token by hand would break the "nothing hand-rolled" rule ([Libraries](../../specs/libraries.md)). Its `PyJWKClient` already fetches and caches a JWKS. The `crypto` extra pulls in `cryptography`, which ES256 needs and which the stand-in uses to make its key.
- `@supabase/supabase-js`. It handles sign-in, silent renewal and sign-out against Supabase Auth, which a hand-written client would have to copy and keep in step.
- Nothing else. The user menu uses `radix-ui`, which is already installed, and `.env` is loaded by Node itself. One open point is in Risks: `tzdata`, for Windows only.

**For other parts:** none.

### Part 2: Sign-in and people (backend)

| File | Change |
|---|---|
| `backend/accountable/auth/__init__.py` (new) | Empty |
| `backend/accountable/auth/keys.py` (new) | Where the public keys come from: the project's JWKS, through `PyJWKClient` with keys kept for 10 minutes, or the stand-in's key in test mode |
| `backend/accountable/auth/tokens.py` (new) | `verify(token, keys, issuer)`: checks the signature, expiry, issuer, audience and `authenticated` role, and gives back the claims (R47) |
| `backend/accountable/auth/person.py` (new) | `Person`, and the `current_person` dependency. It reads `Authorization: Bearer`, verifies the token, adds or updates the person's `users` row (R48) and gives back the `Person`. `CurrentPerson` is the annotated type that routers ask for. |
| `backend/accountable/auth/standin.py` (new) | The stand-in for Supabase Auth, mounted only in test mode (R55). It has the three made-up people, an ES256 key made when it starts, and `/auth/v1/token` (password and refresh token), `/auth/v1/user`, `/auth/v1/logout` and `/auth/v1/.well-known/jwks.json`, answering as Supabase Auth does for the calls supabase-js makes. |
| `backend/accountable/errors.py` | `NotSignedIn`, a 401 with the code `not_signed_in` |
| `backend/accountable/api/__init__.py` | Mounts every router with the `current_person` dependency. `/api/health` lives in `main.py`, so it stays open. Also mounts `people`, and in test mode the stand-in. |
| `backend/accountable/api/people.py` (new) | `GET /api/me` |
| `backend/accountable/api/testing.py` | The reset still needs a signed-in person, and it keeps people (Part 1's `load.py` does the work) |
| `backend/tests/conftest.py` | Database fixtures use `database_url`. `client` is signed in as Ana through the stand-in's key, and a new `client_as(person)` and `token_for(person, **claims)` are added. The builders pass `by=None`. |
| `backend/tests/test_auth.py`, `test_people.py`, `test_standin.py` (new) | See Proof |

**For other parts:** in phase 2, it adds the `search` router to `api/__init__.py` for Part 4.

### Part 3: Records and who changed them (backend)

| File | Change |
|---|---|
| `backend/accountable/records.py` | Every create and update takes a keyword-only `by` argument, the person's id or `None` for the sample data, with no default, so a router can't forget it. It sets `created_by`, `updated_by` and `updated_at` (R49). |
| `backend/accountable/rules/stages.py` | The same for deals, the stage-change entries and the contact made a customer by a win |
| `backend/accountable/rules/deletes.py` | "Delete only this record" sets `updated_by` on the deals and contacts it unlinks |
| `backend/accountable/rules/timeline.py` | Entries and recent activity carry `created_by` |
| `backend/accountable/api/common.py` | A helper that joins `users` twice and gives back `{id, name}` or `null` |
| `backend/accountable/api/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `pipeline.py`, `deletes.py` | Take `CurrentPerson`, pass `by=person.id`, and return `created_by` and `updated_by` |
| `backend/accountable/schemas.py` | Nothing to change, since Pydantic already ignores unknown fields. A test proves a body naming a person is ignored. |
| `backend/tests/test_api.py`, `test_stages.py`, `test_deletes.py`, `test_timeline.py`, `test_dashboard.py` | Updated for the new fields and arguments |
| `backend/tests/test_who.py` (new) | See Proof |

**For other parts:** in phase 3, it removes the old settings tests from `test_api.py`, which Part 4's `test_settings.py` replaces.

### Part 4: Each person's settings and search (backend)

| File | Change |
|---|---|
| `backend/accountable/api/search.py` (new) | `GET /api/search?q=`. For each kind, at most 5 by name plus the total, matched on `name_key` with `search_clause` from `api/common.py` (R52) |
| `backend/accountable/api/settings.py` | Reads and writes `user_settings` for the person. It holds `theme` (`light`, `dark` or `system`, default `system`) and `dashboard_range` (default `6m`). A PUT changes only what it's sent, refuses an empty body, and answers with both (R51). |
| `backend/accountable/api/dashboard.py` | Uses the person's range |
| `backend/tests/test_top_search.py`, `test_settings.py` (new) | See Proof |

**For other parts:** none.

### Part 5: Sign-in screen, app shell and user menu (frontend)

| File | Change |
|---|---|
| `frontend/src/auth/supabase.ts` (new) | Makes the one Supabase client from the two settings, and exposes only what the app uses: sign in, sign out, the session, and changes to it. Tests swap it for a fake with the same shape. |
| `frontend/src/auth/SessionProvider.tsx` (new) | The session, silent renewal, "Your session has ended. Sign in again.", and sign-out clearing TanStack Query's cache (R46) |
| `frontend/src/auth/SignInScreen.tsx` (new), `signin.css` (new) | The sign-in screen and its errors, wait and focus (R46, Screens in `accounts.md`) |
| `frontend/src/auth/initials.ts` (new) | Initials from the display name or the email (R48) |
| `frontend/src/auth/useMe.ts` (new) | `GET /api/me` |
| `frontend/src/components/UserMenu.tsx` (new), `usermenu.css` (new) | The initials button and the Radix dropdown menu: name, email, Theme with three choices, and Sign out (R50) |
| `frontend/src/lib/colorMode.ts` → `frontend/src/lib/theme.ts` | Light, Dark or System. System follows `matchMedia` and its changes. The browser's copy goes under a new key, and the old key is ignored. |
| `frontend/index.html` | The first paint reads the new copy and works out System (R45, R51) |
| `frontend/src/api/client.ts` | Sends the access token and `X-Time-Zone` (from `Intl`). On a 401 it renews once and retries, and otherwise ends the session. |
| `frontend/src/App.tsx` | Shows the sign-in screen when signed out, whatever the address, and returns to that address after sign-in. Applies the person's theme. |
| `frontend/src/main.tsx` | Wraps the app in `SessionProvider` |
| `frontend/src/components/TopBar.tsx` | Phase 3: the dark mode button goes, and `UserMenu` takes its place |
| `frontend/src/components/ServerStatus.tsx` | Its message no longer mentions `npm run dev` (see Risks) |
| `frontend/vite.config.ts` | Passes exactly `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to the browser through `define`, and no other setting. Forwards `/auth` to the API as well as `/api`, for the stand-in. |
| `frontend/src/styles/app.css` | Takes out the dark mode button's styles |
| `frontend/src/test/utils.tsx`, `frontend/src/test/setup.ts` | Render every test inside a signed-in fake session |
| Tests beside each file: `SignInScreen.test.tsx`, `SessionProvider.test.tsx`, `initials.test.ts`, `UserMenu.test.tsx`, `theme.test.ts` (replaces `colorMode.test.ts`), `client.test.ts`, `App.test.tsx`, `TopBar.test.tsx`, `main.test.tsx` | See Proof |

**For other parts:** in phase 2, it puts Part 7's `TopSearch` into `TopBar.tsx`.

### Part 6: Records in the frontend: who added it, and settings data

| File | Change |
|---|---|
| `frontend/src/api/types.ts` | `PersonRef`, plus `created_by` and `updated_by` on records and activities. In phase 3, `Settings` gets `theme` in place of `color_mode`. |
| `frontend/src/api/hooks.ts` | In phase 3, `useSaveTheme` replaces `useSaveColorMode`, keeping the saves-in-order behavior |
| `frontend/src/components/AddedBy.tsx` (new) | "Added by Ana Ruiz · Last changed by Luis Ortega", or "From the sample data" (R49) |
| `frontend/src/lib/format.ts` | The timeline line: "Dec 2, 2026, 3:30 PM · Ana Ruiz" |
| `frontend/src/components/Timeline.tsx` | Shows who added each entry |
| `frontend/src/pages/RecordShell.tsx`, `OrganizationPage.tsx`, `ContactPage.tsx`, `DealPage.tsx` | `AddedBy` at the foot of the details panel |
| `frontend/src/pages/dashboard/RecentActivity.tsx`, `frontend/src/pages/dashboard/fixtures.ts`, `frontend/src/pages/pipeline/fixtures.ts` | The person on each entry, and fixtures with the new fields |
| `frontend/src/pages/DashboardPage.tsx` | Phase 3: the range comes from the person's settings |
| Tests: `AddedBy.test.tsx` (new), `Timeline.test.tsx`, `format.test.ts`, `records.test.tsx`, `panelsWithData.test.tsx`, `DashboardPage.test.tsx`, `RangePicker.test.tsx` | See Proof |

**For other parts:** in phase 3, the `Settings` and `useSaveTheme` changes are for Part 5's menu.

### Part 7: Search box (frontend)

| File | Change |
|---|---|
| `frontend/src/api/search.ts` (new) | The search's types, and `useTopSearch(q)`, with the 200 ms pause. The query is keyed by its text, so a late answer can't replace a newer one. |
| `frontend/src/components/TopSearch.tsx` (new), `search.css` (new) | The box, the three groups, "5 of 12", the empty message, the keyboard, Escape twice, and the combobox roles and count announcement (R52, Screen in `search.md`) |
| `frontend/src/components/TopSearch.test.tsx` (new) | See Proof |

**For other parts:** none.

### Part 8: End-to-end tests

| File | Change |
|---|---|
| `e2e/playwright.config.ts` | Sets every setting itself, whatever the environment or `.env` holds: a SQLite `DATABASE_URL` in the temporary folder, `ACCOUNTABLE_TEST=1`, `SUPABASE_URL` set to the web server's own address, and a made-up key |
| `e2e/people.ts` (new) | The stand-in's three people, the same as in `auth/standin.py` |
| `e2e/fixtures.ts` | A signed-in `page` (Ana by default), `signInAs(page, person)`, and `resetData` with a token. The guard against requests to the internet stays, and it now also proves no test reaches Supabase. |
| `e2e/signin.spec.ts`, `who.spec.ts`, `search.spec.ts`, `user-menu.spec.ts` (new) | See Proof |
| `e2e/color-mode.spec.ts` | Deleted in phase 3. `user-menu.spec.ts` covers what it did, through the menu. |
| The other `e2e/*.spec.ts` | Only what signing in changes |

**For other parts:** none.

### Part 9: Harness and docs

| File | Change |
|---|---|
| `AGENTS.md` | ui-check needs `npm run dev:offline`, not `npm run dev`; `.env` and its three settings; tests never reach Supabase |
| `.claude/agents/ui-check.md` | Opens http://localhost:5190, signs in as a stand-in person, and checks the sign-in screen, search results and user menu too |
| `docs/TECH_STACK.md` | It still says the data is in a local SQLite file and "Later, Supabase…". It should say Postgres on Supabase, Render, SQLite for tests and offline, and `.env`. |
| `docs/STATUS.md` | How to set up `.env` and the Supabase project, run offline, build and start, deploy to Render; and what was built |
| `docs/specs/*.md`, `docs/spec.md` | The read-back at the end, where any drift found is fixed |

### Contracts between the parts

These are fixed before phase 1, so the parts can be built at the same time:

1. **Settings** (`config.py`): `Settings(database_url, supabase_url, supabase_publishable_key, api_port, web_port, test_mode, render_host)`. `render_host` is `RENDER_EXTERNAL_HOSTNAME` or `None`.
2. **Engine** (`db.py`): `make_engine(url: str) -> Engine`. The `IMMEDIATE` option still means "this transaction may write".
3. **Tables** (`db.py`):
   - `users(id text primary key, email, display_name null, created_at, updated_at)`;
   - `user_settings(user_id → users.id, key, value)`, keyed on `(user_id, key)`;
   - `created_by` and `updated_by`, `text null → users.id`, on organizations, contacts, deals and activities.
4. **Person** (`auth/person.py`): `Person(id: str, email: str, display_name: str | None)` with a `name` property (display name, or else email). Routers ask for `person: CurrentPerson`.
5. **Writes** (`records.py`, `rules/stages.py`, `rules/deletes.py`): each write function takes a keyword-only `by: str | None`, with no default.
6. **API shape**: `created_by` and `updated_by` are `{id, name}` or `null`; `GET /api/me` is `{id, email, display_name}`; settings are `{theme, dashboard_range}`; search is `{organizations, contacts, deals}`, each `{items, total}`. These follow [API](../../specs/api.md).
7. **Time** (`clock.py`): `clock.today()` and `clock.now()` keep their names and their test replacements.
8. **Frontend session** (`auth/SessionProvider.tsx`): `useSession()` gives back `{ status: "loading" | "signed_out" | "signed_in", accessToken, signOut }`. `client.ts` reads the token through a getter that the provider sets, and `api()` keeps its signature.
9. **Stand-in people**: Ana Ruiz, Luis Ortega, and one with no display name, at made-up `@example.com` emails, with made-up passwords that belong to nobody. They're written in `auth/standin.py` and `e2e/people.ts`.

## Order of work

Each phase ends with a gate: `npm run check` passes, with its real output recorded in STATUS.md, before the next phase starts. Within a phase, the parts work at the same time. Parts 1 to 3 and 4 to 8 depend on each other only through the contracts above.

### Before phase 1: the Supabase project (done by a person, not an agent)

1. In Supabase, switch the project's JWT signing keys to asymmetric ones (R47).
2. Turn sign-ups off in the Auth settings (R46).
3. Add the team, each with a password and a `display_name` in their user metadata (R48).
4. Fill `.env` from `.env.example`, using the session pooler's connection string (R53).

None of this is needed for `npm run check`. Phase 1's last step needs it.

### Phase 1: Sign-in and the database

1. **Part 1 first:** install the new packages, and write `config.py`, `db.py`, `0002_people.py` and `env.py`, since the other parts build on these.
2. **Then in parallel:**
   - **Part 1:** `clock.py`, `migrate.py`, `main.py`, `serve.py`, the seed, `with-env.mjs`, `dev-offline.mjs`, `render.yaml`, `.env.example`, and its tests.
   - **Part 2:** the token check, people, the stand-in, `/api/me`, every router behind sign-in, and `conftest.py`.
   - **Part 3:** `by` on every write; `created_by` and `updated_by` in every answer.
   - **Part 5:** the Supabase client, the session, the sign-in screen, the gate in `App.tsx`, the token and time zone in `client.ts`, and `vite.config.ts`. The dark mode button stays until phase 3.
   - **Part 6:** `PersonRef` in types, `AddedBy`, and the name on timelines and recent activity.
   - **Part 8:** the config, the fixtures, `people.ts`, `signin.spec.ts` (without signing out, which comes with the menu), `who.spec.ts`, and the existing specs passing signed in.
3. **Gate:**
   - `npm run check` passes.
   - `npm run dev:offline` opens and signs in.
   - **By hand, against Supabase:** `npm run build`, then `npm start`. Sign in as two people, add a record as one and open it as the other (success criterion 6).
   - Deploy to Render once from the branch, and sign in at the `onrender.com` address.

### Phase 2: Search

1. **In parallel:**
   - **Part 4:** `GET /api/search` and its tests.
   - **Part 7:** `api/search.ts` and `TopSearch`.
   - **Part 8:** `search.spec.ts`.
2. **Then:** Part 2 registers the router, and Part 5 puts `TopSearch` into the top bar.
3. **Gate:** `npm run check` passes, and the R42 search time is under a second.

### Phase 3: The user menu

1. **In parallel:**
   - **Part 4:** settings for each person, and the dashboard reading the person's range.
   - **Part 6:** the `Settings` type, `useSaveTheme`, and `DashboardPage`.
   - **Part 5:**
     - `theme.ts`, `index.html`, `UserMenu`, and signing out;
     - the dark mode button taken out of `TopBar` and `app.css`;
     - `ServerStatus`.
   - **Part 3:** the old settings tests taken out of `test_api.py`.
   - **Part 8:** `user-menu.spec.ts`, signing out in `signin.spec.ts`, and `color-mode.spec.ts` deleted.
2. **Gate:** `npm run check` passes.

### Finish

1. **Part 9:** AGENTS.md, `ui-check.md`, TECH_STACK.md and STATUS.md.
2. **Spec read-back:** read every part of `spec.md` and the area files this change wrote, and check each one against the code (AGENTS.md).
3. **By hand, against Supabase, with the built app:** the checks under "Checks by hand" in Proof.
4. **The ui-check subagent:** run against `npm run dev:offline`, after a restart of the session, since its file changed.
5. **The reviewer subagent:** run against `docs/REVIEW.md`, then fix its findings.
6. **Improve the harness:** follow `docs/IMPROVE.md`.

## Risks

1. **Nothing automated runs on Postgres.** CI has no secrets, and the tests use SQLite (Testing's known limit). Migration `0001` has never run on Postgres. The advisory lock, Row Level Security, psycopg and the pooler are only checked by hand.
   - *What we do:* use no SQL that only one database understands. The exceptions are the advisory lock and Row Level Security, which are gated on the database and covered by the checks by hand.
   - *Suggestion:* allow pytest to run against a Postgres URL given in an environment variable, so these tests can be run on a throwaway database before a merge.
2. **The stand-in may not match Supabase Auth.** The end-to-end tests and ui-check only ever sign in against the stand-in. If supabase-js calls a path or expects a field that the stand-in doesn't give, the tests pass while the real sign-in breaks.
   - *What we do:* write the stand-in from supabase-js's own source at the installed version. Signing in against Supabase is part of both gates by hand.
3. **The project's signing keys.** If the project still uses the legacy shared secret, every token is refused, because `.env` holds no secret to check it with.
   - *What we do:* switching to asymmetric keys is step 1 of "Before phase 1". The error the backend logs names this cause.
4. **The one-second limit for each unit test.** The slowest test today takes 0.95 s (`test_seed.py::test_the_command_does_nothing_unless_the_answer_is_yes`), and the seed test gains work in this change.
   - *What we do:* make the signing key once per session, not per test, keep reusing the template database, and measure at each gate (see Proof).
5. **Tests reaching the team's data or the internet.** A stray `DATABASE_URL` in the shell or in `.env` could point a test at Supabase.
   - *What we do:* `conftest.py` and `playwright.config.ts` set every setting themselves, and test mode refuses any database that isn't SQLite. A test proves that refusal.
6. **Where the publishable key and token are kept.** The browser has the publishable key, and supabase-js keeps the session in `localStorage`, where any script on the page could read it.
   - *What we do:* turn on Row Level Security with no policies and turn sign-ups off (both are in the spec), and add no third-party scripts. A test checks by hand that the publishable key reads nothing through Supabase's own API.
7. **Database connections.** `npm run dev` and Render share the session pooler, which allows a limited number of clients.
   - *What we do:* keep a small pool in `make_engine`, and check the pooler's limit in the project's database settings before choosing the size.
8. **Things about Render that aren't confirmed.** It isn't confirmed whether the free plan allows a health check path, whether its Python runtime has Node for the frontend build, or whether settings entered with `sync: false` are there at build time. Vite needs them at build time.
   - *What we do:* check Render's docs before writing `render.yaml`. If the settings aren't there at build time, the server writes the two public settings into `index.html` when it serves it, which also needs a line in the spec.
9. **Time zones on Windows.** Python's `zoneinfo` needs the `tzdata` package on Windows. Without it, every time zone is unknown there, and "today" falls back to UTC (R56).
   - *Recommendation:* add `tzdata` for Windows only (`; sys_platform == "win32"`). It's the official package for this and is pure data. It's left for you to decide, because the intent asks for no new packages without a case.
10. **The unreachable-server message.** "Check that npm run dev is still running." is wrong on Render, and the spec doesn't say what replaces it.
    - *Proposal:* "Can't reach the Accountable server. Check your internet connection and try again." It goes into `design.md` before phase 3.
11. **Development works on the team's data.** A bug in a branch run with `npm run dev` changes the shared records, and `npm run seed` replaces them for everyone.
    - *What we do:* the seed asks for the project ref (R4), and offline is the default for trying things out (R55). Ask for this in review.
12. **Parallel parts drifting apart.** Two agents may read a contract differently.
    - *What we do:* the contracts above are the only meeting points. Each gate runs the whole of `npm run check`, so a mismatch fails before the next phase starts.
13. **Gitleaks and the made-up passwords.** gitleaks might flag the stand-in's made-up passwords.
    - *What we do:* choose values it doesn't flag. Widening `.gitleaks.toml` needs your OK first, as AGENTS.md says.
14. **Coverage and complexity.** The new code must keep coverage at 80% and stay within a complexity of 15. `auth/standin.py` and `TopSearch.tsx` are the likeliest to grow.
    - *What we do:* keep them as small functions with one purpose (STANDARDS.md).

## Proof

Each test cites the requirement it proves. Unit tests run in `npm run check:quick` and in CI. The end-to-end tests run in `npm run check`, on this computer only.

### Backend unit tests (pytest)

| File | What it proves |
|---|---|
| `test_auth.py` (new) | **R47**: every `/api` route, listed from the app's own routes so a new one can't be missed, refuses each of these with a 401 `not_signed_in` and no data: no token, a malformed token, an expired one, one signed with another key, one from another issuer, one without the `authenticated` role. `/api/health` answers `{"ok": true}` with no token. A token's `sub` is the person, and a body or header naming someone else changes nothing. The keys are fetched once and kept, with the fetch replaced in the test, so nothing reaches the network. |
| `test_people.py` (new) | **R48**: a person is added on their first request and updated when their email or display name changes; the name is the display name or the email; `GET /api/me` |
| `test_standin.py` (new) | **R55**: the stand-in signs in the three people, refuses a wrong password, renews a session and gives its keys. Without test mode, `/auth/v1/…` and `/api/test/reset` are 404. |
| `test_who.py` (new) | **R49**: `created_by` and `updated_by` for each kind of record and activity, through the API, with two people. Changes made by a rule are included: a stage-change entry, a contact made a customer, a deal unlinked by "Delete only this record". A move sets `updated_by`. Sample data answers `null`. |
| `test_top_search.py` (new) | **R52**: names found in any case and with or without accents ("mexico" finds "Casa Solana México"); every word must match; at most 5 of each kind, sorted, with the total; `%` and `_` are taken as text; an empty `q` gives nothing. **R42**: under 1 second on the volume data. |
| `test_settings.py` (new) | **R51**: System and `6m` when unset; saved and read back; a PUT of one setting leaves the other; an empty PUT is refused; Ana's change leaves Luis's settings alone; the dashboard uses the person's range |
| `test_clock.py` (new) | **R56**: "today" and the start of the day in the zone a request sends, using the Mexico City evening example from the spec; UTC with no zone or an unknown one; a deal late in one zone and not in another |
| `test_config.py` (new) | **R53, R55**: each missing setting is named with the spec's message; test mode refuses a Postgres `DATABASE_URL`; `postgresql://` gets the psycopg driver |
| `test_migrations.py` (new) | **R2**: `0002` upgrades a database made by `0001` that holds data, and old-style inserts (no `created_by`, no `activities.updated_at`) still work after it; the downgrade works; the migrated tables match `db.py` |
| `test_serving.py` (new) | **R54**: with a built frontend in a temporary folder, `/` and `/deals/7` get `index.html`, a file is served as itself, and `/api/…` is still the API. Without the folder, nothing is served. |
| `test_startup.py` | **R2**: sample data only when the tables were created from nothing |
| `test_seed.py` | **R4**: keeps people and their settings; the confirmation is `yes` on SQLite and the project ref on Postgres (worked out from a made-up `SUPABASE_URL`, no connection made); `--yes` refused on Postgres |
| `test_security.py` | The host check: the Render name is accepted only when `RENDER_EXTERNAL_HOSTNAME` is set |
| `test_health.py` | `{"ok": true}` |
| `test_concurrency.py` | **R3**: two people saving at once both succeed (SQLite) |
| `test_api.py`, `test_stages.py`, `test_deletes.py`, `test_timeline.py`, `test_dashboard.py` | Still pass with the person passed through. Recent activity and timelines carry `created_by`. |

### Frontend unit tests (Vitest)

| File | What it proves |
|---|---|
| `SignInScreen.test.tsx` (new) | **R46**: the wrong-password and unreachable messages; the email kept and the password cleared; "Signing in…" with the button disabled; Enter signs in; the cursor starts in Email |
| `SessionProvider.test.tsx` (new) | **R46**: a session that fails to renew shows "Your session has ended. Sign in again." and returns to the same page after sign-in; signing out clears the cached records |
| `client.test.ts` | **R47, R56**: the token and `X-Time-Zone` are sent; a 401 renews once and retries; a second 401 ends the session |
| `App.test.tsx` | **R46**: signed out, any address shows the sign-in screen |
| `initials.test.ts` (new) | **R48**: "AR", "AC" for "Ana María de la Cruz", "A", "ÁP", and the email's first letter |
| `UserMenu.test.tsx` (new) | **R50**: the label "Account: Ana Ruiz"; name and email; the email alone with no display name; the three theme choices with the current one ticked; the keyboard (Enter, Space, arrows, Escape with focus back on the button); Sign out |
| `theme.test.ts` (replaces `colorMode.test.ts`) | **R45**: System follows `matchMedia` and its changes; the copy is written and read; the database wins over the copy |
| `TopBar.test.tsx` | **R45, R50**: no dark mode button. The menu's choices wait for the saved theme, go back with "Couldn't save the theme: …" when a save fails, and save quick choices in order. |
| `TopSearch.test.tsx` (new) | **R52**: the three groups, "5 of 12", a group with no results left out, the empty message; arrows and Enter open a record and empty the box; Escape twice; a late answer never replaces a later one; the result count announced |
| `AddedBy.test.tsx` (new), `Timeline.test.tsx`, `format.test.ts`, `panelsWithData.test.tsx`, `records.test.tsx` | **R49**: "Added by … · Last changed by …", "Last changed" left out until a change, "From the sample data", and "Dec 2, 2026, 3:30 PM · Ana Ruiz" |
| `DashboardPage.test.tsx`, `RangePicker.test.tsx` | **R36, R51**: the range comes from the person's settings |
| `tokens.test.ts` | Unchanged, still passing: the contrast of every pair, the initials button's `--ink` and `--on-ink` included |

### End-to-end tests (Playwright)

Each runs against the stand-in, never Supabase. The fixture's guard fails any request to the internet.

| File | What it proves |
|---|---|
| `signin.spec.ts` (new) | **R46**: signed out, each section's address shows the sign-in screen, then that same page after signing in; a wrong password; still signed in after a reload; signing out from the menu shows the sign-in screen, and the back button shows no records |
| `who.spec.ts` (new) | **R49**: Ana adds an organization and a note; Luis, in a second browser context, sees "Added by Ana Ruiz", edits the organization, and both see "Last changed by Luis Ortega"; a sample record shows "From the sample data" |
| `search.spec.ts` (new) | **R52**: part of a name in mixed case finds an organization, a contact and a deal, and each result opens its page; the keyboard path; the empty message |
| `user-menu.spec.ts` (new, replaces `color-mode.spec.ts`) | **R45, R50, R51**: choosing Dark changes every section, a dialog and a toast, and is kept after a reload; no flash of the other mode before the settings arrive; System follows Chrome's emulated light and dark; a failed save goes back with its message; Ana's theme and range don't change Luis's |
| The existing specs | **Success criterion 2**, "signed in, everything works as before": they all pass signed in |

### Checks by hand, with the built app against Supabase

These are done at the phase 1 gate and at the finish, because nothing automated reaches Supabase. The results go in STATUS.md.

1. On a Supabase project with no tables, `npm start` creates the tables and loads the sample data. A second start loads nothing more (R2).
2. Supabase's security advisor, through the Supabase MCP server's `get_advisors`, reports no table without Row Level Security. A request to `/rest/v1/organizations` with the publishable key gets no rows.
3. A sign-up through `/auth/v1/signup` with the publishable key is refused (R46).
4. Two people sign in, in two browsers. One adds a record, and the other sees "Added by…" after a refresh (success criteria 3 and 6).
5. Both people drag the same column at the same moment, and both moves are saved (R3, on Postgres).
6. Search finds "México" by typing "mexico" (success criterion 4, on Postgres).
7. On Render, after 6 PM in Mexico City, "today" is still that day (R56). The health check passes, and the `onrender.com` address answers over HTTPS (R54).
8. `npm run seed` names the project, refuses `yes`, and works with the project ref (R4).

### Unit test time

At each gate, `uv run pytest --durations=0` and Vitest's per-test times are read, and the slowest test of each is recorded in STATUS.md. Any test at 1 second or more on this computer is fixed before the gate passes. The intent requires this for every unit test, old and new.

### Success criteria

| Criterion from the intent | Proved by |
|---|---|
| 1. `npm run check` passes and never touches Supabase, with or without the settings in `.env` | `npm run check` run at each gate both with `.env` present and with it renamed. `test_config.py`'s refusal of Postgres in test mode, and the end-to-end guard against requests to the internet. |
| 2. Signed out, every page shows sign-in and every route refuses; signed in, everything works | `test_auth.py`, `App.test.tsx`, `signin.spec.ts`, and every existing spec passing signed in |
| 3. Who added each record and activity, and who last changed each record | `test_who.py`, `AddedBy.test.tsx`, `who.spec.ts`, and check by hand 4 |
| 4. Search by part of a name, in any case | `test_top_search.py`, `TopSearch.test.tsx`, `search.spec.ts`, and check by hand 6 |
| 5. Theme and range kept for each person; System follows the device | `test_settings.py`, `theme.test.ts`, `user-menu.spec.ts` |
| 6. The built app runs on this computer as Render runs it, signed in against Supabase | `test_serving.py`, and checks by hand 1 to 8 |
