# Independent review: `multi-user` against `main`

Reviewed on 2026-12-07 against `docs/REVIEW.md`, at `dc5349d` (`git diff main...HEAD`, 9 commits, 172 files). Style was skipped at the owner's request, and so was the "Meets STANDARDS.md" pass.

How each finding was checked:
- **Proven:** a probe was run (each probe was deleted afterwards).
- **By reading:** the code and the library's source were read, but nothing was run.

Nothing in this review ran against Postgres or Supabase.

## Important

### 1. Older code can't start on a database that a newer branch has migrated (R2)

`backend/accountable/main.py:113` calls `upgrade(engine)` on every start, and `backend/accountable/migrate.py:24-27` runs `command.upgrade(config, "head")`. `npm run seed` does the same (`seed/__main__.py:62`).

If the database is at a revision that this code has no file for, Alembic stops with an error, and the server doesn't start.

**Proven.** A probe migrated a SQLite file with this branch's code, then set `alembic_version` to `0003`, as a later branch's migration would, and started again:

```
first start, created: True
restart on a newer database FAILED: CommandError - Can't locate revision identified by '0003'
```

**Failure scenario:**
1. This branch is merged and deployed to Render.
2. The next branch adds migration `0003`, and someone runs it with `npm run dev`. `npm run dev` uses the same Supabase project (R2, R54), so it migrates the team's database to `0003`.
3. Render's free plan spins the service down after 15 minutes without a visit. On its next start, `lifespan` raises, and the team's app is down until the new branch is deployed.

R2 (`docs/specs/platform.md:14`) promises the opposite: "Each migration works with the code from before it as well as the code after it, since a branch run with `npm run dev` migrates the database that Render's older code is still using." The migrations themselves keep that promise; the startup code breaks it.

Why Important: it breaks behavior the spec says works, and the failure takes the shared deployment down. It won't show until the next migration, so it is easy to miss.

## Minor

### 2. A failed save of the theme or range can show an older value, or one never saved

`frontend/src/api/hooks.ts:258-266`, `useSaveSetting`.

The saves run one after another (`scope: { id: "settings" }`). But TanStack Query runs `onMutate` at once even for a save that is queued (`node_modules/@tanstack/query-core/src/mutation.ts:337-367`, v5.108.4). So each queued save remembers a "previous" value that the save before it hadn't confirmed yet.

**Proven** with a temporary Vitest probe on the hook. The saved theme was System. Dark was picked, then Light, then the first save failed:

```
after both clicks: light
after the first save failed, second still waiting: system
right after the second save failed: dark
```

So the screen went back to System while Light was still saving, which `REVIEW.md`'s "Overlap" case forbids. When the second save failed too, it showed Dark, which was never saved. A refetch corrects it once a `useSettings` observer is mounted (`onSettled`, line 270).

There is no test for two overlapping saves where the first fails, which AGENTS.md now asks for.

### 3. Any failure to renew the session signs the person out, even a dropped connection

**By reading.** In `frontend/src/auth/supabase.ts:71-74`, `renew()` returns `null` on any `error` from `refreshSession()`. That includes a network failure. `SessionProvider.tsx:96-98` then calls `end()`, which clears every query and shows "Your session has ended. Sign in again."

**Failure scenario:**
1. A laptop wakes after more than an hour asleep, so the access token has expired.
2. The first API call gets a 401 while Supabase is briefly unreachable.
3. The person is sent to the sign-in screen, and an open form loses what was typed.

supabase-js keeps the stored session after a retryable fetch error, so a reload signs them straight back in. That shows the session hadn't ended.

R46 says the sign-in screen opens when the session "can't be renewed". A dropped connection is a different case, and the app already has a message for it (`NETWORK_MESSAGE`). Not run.

### 4. The spec doesn't say that a removed person keeps access until their token expires

`docs/specs/accounts.md:28` says "A person removed in Supabase can't sign in any more". That is true for new sign-ins.

But the backend checks tokens only by signature and claims, and never asks Supabase (`backend/accountable/auth/tokens.py:30-44`). So an access token already issued keeps working until its `exp`. Supabase's default lifetime is 1 hour; this project's setting wasn't checked.

The known limits (`accounts.md:75-80`) don't mention it. `REVIEW.md`'s "Described by the spec" pass now asks for this kind of limit.

### 5. The spec contradicts itself on the user menu's hover fill

`docs/specs/accounts.md:68` gives the item under the pointer or keyboard the `--raised-hover` fill. Four lines later, `:72` says "The row under the pointer or the keyboard has the `--row-hover` fill."

The code follows line 68 (`frontend/src/components/UserMenu.css:62`), as does `design.md:86`. Line 72 is the stale one.

### 6. If the settings fail to load, the theme choices stay disabled with no explanation

`frontend/src/components/UserMenu.tsx:54` disables the three themes while `saved === undefined`, so that a failed save always has a saved value to go back to (`REVIEW.md`'s second case).

If `GET /api/settings` fails, `saved` stays undefined. The menu then shows greyed-out choices with no message, until something refetches.

**By reading.** No spec line covers this state.

## Not confirmed: to check by hand before relying on it

- **Nothing has run on Postgres or Supabase.**
  - Success criterion 6 ("The built app runs on this computer the way Render runs it, signed in against Supabase") and the plan's Proof are still open. `docs/STATUS.md` lists them under "Still to do, by hand".
  - Postgres-only code that no test exercises:
    - the advisory lock in the `begin` event (`db.py:227-232`);
    - Row Level Security in migration 0002;
    - psycopg;
    - the `LIKE … ESCAPE` search on Postgres.
  - On the advisory lock: by reading SQLAlchemy 2's source, running a query inside the `begin` event can't recurse (`Connection._autobegin` is guarded by `__in_begin`, `engine/base.py:842-844`). That is not proof on a real server.
- **Connection pool:** `pool_size=3, max_overflow=2` (`db.py:225`) against up to 40 request threads, each write holding a connection and the advisory lock. A burst could hit SQLAlchemy's 30 s pool timeout and get a 500. Not measured, and unlikely for a small team.
- **A custom domain on Render later:** `LocalHostsOnly` (`main.py:47-69`) accepts only localhost and `RENDER_EXTERNAL_HOSTNAME`. With a custom domain added, Render sends that domain as the health check's Host header, so the check would get a 400. Visitors to that domain would get one too. Not an issue today.

## Concerns from the earlier review that turned out not to be problems

- **Unknown `kid` refetching the JWKS on every request.** PyJWT 2.15.1 forces a refetch at most once every 30 s (`cooldown_duration`, `.venv/.../jwt/jwks_client.py:281-290`), and the lookups are serialized by a lock. Garbage tokens can't make it hammer Supabase.
- **Render's health check against the host check.** With no custom domain, Render sends the service's onrender.com name as the health check's Host header ([Render docs: Health Checks](https://render.com/docs/health-checks)). That is the `RENDER_EXTERNAL_HOSTNAME` the host check accepts.

## Checked and sound

- **Every route needs sign-in.**
  - Every router is mounted with `Depends(current_person)` (`api/__init__.py:35-45`). FastAPI caches the dependency per request, so the token is checked once.
  - The only open routes are `/api/health`, which returns `{"ok": true}`, and the built frontend.
  - The frontend catch-all refuses `api/…` and `auth/…` paths. It serves only files inside `dist` (`resolve()` plus `is_relative_to`, `main.py:96-104`).
- **Tokens.**
  - Only ES256 and RS256 are accepted. `exp`, `iat`, `sub`, `iss` and `aud` are required, audience and issuer are checked, and `role` must be `authenticated` (`auth/tokens.py`).
  - The person comes only from `sub`.
  - A JWKS fetch failure gives a 503 `sign_in_unavailable`, and any other error a 401 `not_signed_in`.
- **Test mode can't reach the team's data.** `Settings.__post_init__` refuses test mode on anything but SQLite (`config.py:49-52`). The stand-in and `/api/test/reset` are mounted only in test mode.
- **Seed.** On Supabase it asks for the project ref to be typed, and `--yes` is refused there (`seed/__main__.py:49-57`).
- **Who added and changed each record (R49).**
  - `by` reaches every write: records, activities, deal edits and moves, stage-change and status-change entries, and the rows a delete unlinks.
  - The only update without it is `ordering.renumber`, which only respaces card positions. That isn't a change to the record.
- **Settings.** They are read and written only for `person.id`. The PUT deletes, then inserts, inside the request's write transaction.
- **"Today" per person (R56).**
  - The time zone is held in a ContextVar and reset in a `finally`.
  - Unknown, empty, path-like or overlong names fall back to UTC without raising. A probe tried `"America"`, `"../etc"`, a NUL byte and 300 characters.
- **Search (R52).**
  - `%`, `_` and `\` are escaped, and the query matches the folded `name_key` on both databases.
  - Each group is capped at 5, with its total.
  - Answers are cached by their text, so a late answer can't replace a newer one.
- **Session (R46).**
  - One renewal is shared by all the requests that fail at once. A second 401 after renewing ends the session.
  - Sign-out and session end clear the query cache, so the next person sees nothing of the last one's.
- **Spec index.** R1–R56 are each defined once in `docs/specs/`, with no gaps, and `docs/spec.md`'s index gives the right file for R46–R56.
- **Checks.** On this branch `npm run check` last passed after the harness round: pytest 327, Vitest 303, Playwright 61 of 61, "All passed." The keyboard drag test it includes passed 40 of 40 runs with `--repeat-each`.
