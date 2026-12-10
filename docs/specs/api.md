# API

Part of the [Accountable spec](../spec.md). The endpoints, their errors, and where the rules behind them live.

The API is JSON under `/api`. During development the Vite server forwards `/api` to FastAPI; the built app serves the API and the frontend from one server (R54).

Every route but `/api/health` needs a signed-in person (R47). Each request carries `Authorization: Bearer <token>`, and `X-Time-Zone` with the browser's time zone, such as `America/Mexico_City` (R56). A request with no valid token gets a 401 with the code `not_signed_in` and no data. If the project's public keys can't be fetched from Supabase, so no token can be checked, the answer is a 503 with the code `sign_in_unavailable` and the message "Couldn't check your sign-in with Supabase. Try again in a moment."

Errors come back as `{"error": {"code", "message", "fields"}}`, and the frontend shows each message beside the field it names. Lists answer `{items, total, page, page_size}`, 25 per page by default and at most 100. An organization's or a contact's own answer, every deal (in its own answer, in lists and on the board) and every timeline entry and activity come with `created_at`, `updated_at`, and `created_by` and `updated_by` as `{id, name}`, where `name` is the display name or the email, or `null` for the sample data (R49). The rows of the organization and contact lists don't.

| Method and path | Purpose |
|---|---|
| `GET/POST /api/organizations`, `GET/PATCH /api/organizations/{id}` | list (with `q`, `sort`, `order`, `page`, `page_size`), create, read with its contacts and deals, update |
| `GET/POST /api/contacts`, `GET/PATCH /api/contacts/{id}` | list (also `status`, `organization_id` and, for the Copilot, `idle_days`, R59), create, read with organization, deals and timeline (`deal_activity=true\|false`), update |
| `GET/POST /api/deals`, `GET/PATCH /api/deals/{id}` | list (also `stage`, and for the Copilot `open=true`, `close_from` and `close_to` as ISO dates, both included, `late=true` and `idle_days`, R59), create, read with timeline, update (stage changes go through the same rules as a move). The list's answer also has `total_value_cents`, the value of every deal that matches, not just the page. |
| `POST /api/deals/{id}/move` | `{stage, before_id, after_id}`: changes stage and place in one transaction, adding the timeline entries and the contact change |
| `GET /api/pipeline` | every open deal, plus Won and Lost from the last 90 days, by column, with totals |
| `POST /api/activities`, `GET/PATCH/DELETE /api/activities/{id}` | log, read (for the Copilot's "Mark follow-up done" card, R61), edit and delete notes, calls and emails. A `null` for `follow_up_done` in an edit means "no change". Stage-change and status-change entries can't be edited or deleted here. |
| `GET /api/{kind}/{id}/links` | what a delete would affect, for the dialog |
| `POST /api/{kind}/{id}/delete` | `{mode: "all" \| "only" \| "some", delete_ids, dry_run}`: carries out the choice, or with `dry_run: true` says what it would delete without doing it |
| `GET /api/dashboard?range=3m\|6m\|12m\|ytd` | every dashboard figure in one call; a figure that can't be worked out is `null` |
| `GET/PUT /api/settings` | the signed-in person's dashboard range and theme (R51). A PUT changes only the settings it is sent, refuses a body with neither, and answers with both. |
| `GET /api/me` | the signed-in person: `id`, `email`, `display_name` |
| `GET /api/search?q=` | the top-bar search (R52): `{organizations, contacts, deals, products}`, each `{items, total}`, with at most 5 items sorted by name. Organizations have `id`, `name`, `industry`; contacts `id`, `name`, `organization`; deals `id`, `name`, `stage`, `organization`; products `id`, `name`, `unit_price_cents`, active ones only. An empty `q` finds nothing. |
| `GET /api/follow-ups` | the notes, calls and emails whose follow-up isn't done, with `overdue=true`, or `due_from` and `due_to` as ISO dates, both included. Overdue first, then by date, each with the contact or deal it belongs to. A list answer, with paging. |
| `GET /api/copilot/status` | whether the Copilot is ready: `{model, key_set, free_requests: {remaining, limit} \| null, credit: {remaining_cents, limit_cents} \| null, warnings, error: {code, message} \| null}`, from OpenRouter's key check (R64, R65). It never includes the key. |
| `POST /api/copilot/messages` | `{messages}`: the conversation so far, each `{role, content, tool_calls, tool_call_id}` with `role` one of `user`, `assistant`, `tool` and `app` (the app's own notes, such as a confirmed card), ending with the person's message of at most 2,000 characters. Answers with a stream of JSON lines (`application/x-ndjson`), one event each: `step` (`id`, `label`, `state`: running, done or failed), `card`, `answer` (`text`, `based_on`, `looked_up`, `model`, and `history`, the messages to send back next time) or `error` (`code`, `message`) (R58–R61, R64). A badly shaped conversation gets a 422, and one over 2 MB a 413 with the code `too_large`. |
| `POST /api/copilot/changes/confirm` | `{change}`: a change card's signed change. Makes it through the same route the app uses, and answers with that route's own answer or error. An unsigned, expired, used or other person's change gets a 409 with the code `change_expired` (R61). |
| `GET/POST /api/products`, `GET/PATCH /api/products/{id}` | the price list (R67–R73): the whole list, archived ones included, each `{id, name, description, unit_price_cents, active}`, sorted by name; add; read with who added and last changed it; edit, where `active: false` archives and `active: true` restores. A taken name gets a 422 on `name`. There's no delete. |
| `GET /api/stages` | each stage's key, name, default probability and whether it's closed |
| `GET /api/health` | a health check, open to anyone, answering only `{"ok": true}` |
| `POST /api/test/reset` | puts the sample data back, and everyone's settings, and the stand-in for OpenRouter's state, so nothing of a test carries into the next test file. It exists only when `ACCOUNTABLE_TEST=1`. |
| `DELETE /api/test/products` | empties the price list, so the products end-to-end tests start with none. It exists only when `ACCOUNTABLE_TEST=1`; the app itself never deletes a product (R72). |
| `/auth/v1/…` | the stand-in for Supabase Auth (R55), at the paths Supabase Auth uses. It exists only when `ACCOUNTABLE_TEST=1`. |
| `/openrouter/api/v1/…`, `POST /api/test/openrouter` | the stand-in for OpenRouter (R66), at the paths OpenRouter uses (`GET /key`, `POST /chat/completions`), and `{state, reset_ms}`, the key state it reports (R66 lists them). They exist only when `ACCOUNTABLE_TEST=1`. |

The API answers only requests made to `127.0.0.1` or `localhost`, on any port, and on Render to the service's own `onrender.com` name (`RENDER_EXTERNAL_HOSTNAME`, R54). Any other name in the `Host` header gets a 400 with the code `invalid_host` and no data, so a page on another site can't reach the API by pointing its own domain at this computer (DNS rebinding). Vite's dev server refuses other names too.

The rules about stages, deletes, timelines and the dashboard live in the backend, in `backend/accountable/rules/`, one module per area, so the API and any future client share them. The routers stay thin and call them. The frontend never works out a stage's probability or a delete's effect by itself.

The Copilot lives in `backend/accountable/copilot/`: the talk with OpenRouter, the tools, the change cards and their signatures, and the stand-in. Its tools call the routes above in the same process, with the person's own token and time zone, never the database (R58). The follow-ups list and the new list filters follow the same rules as the dashboard's follow-ups (R22) and the "Late" badge (R10), in `backend/accountable/rules/`.

### Where the books code meets this app

Products, and later quotes, invoices, bills and the bookkeeping, come from the course's own line of the app (`week2day4-end`), each in its own module under `backend/accountable/` with its tables, routes, rules and sample data, kept as the course wrote them. Where that code meets this app, small bridge modules give it this app's pieces under the names it uses:
- its tables of organizations, contacts, deals and people are this app's (`db.py`); `users.py` reads a person's name from `display_name`, and the course's made-up teammates aren't brought, so its sample data is put down to nobody and shows as "Sample data" (R49);
- `db.reading()` and `db.writing()` open the request's own engine, which the `RequestEngine` middleware sets, with this app's rule that saves run one at a time (R3: `writing()` takes the same lock as `Conn`). Outside a request they stop rather than reach a database nobody chose;
- `api.Today` and `api.Now` are the person's own today and the current time (R56, `clock`), through `db.local_today()` and `db.utc_now()`, which tests can still override;
- the field types and request parameters its routes share (`api.PathId`, `api.Cents`, `api.Request` and the like) live in `fields.py`, outside the `api` package so the sample data and `who.py` load without the routers, and `accountable.api` re-exports them;
- its `CurrentUser` is the signed-in person's id, from this app's `CurrentPerson` (R47), and its "who added and changed it" (`who.py`) writes this app's `created_by` and `updated_by` (R49) and answers in the same shape as every other record;
- its field errors (`api.FieldError`, a `ValidationFailed`) and "not found" come back in this app's error shape. A request that reached one of its routes gets that area's own field messages, as the course gave them (`api.AREA_MESSAGES`, keyed by the word after `/api`, such as `products`), since the CRM and products both have a description and only the CRM's is required.

In the browser, its screens live under `frontend/src/finance/`, laid out as the course's `src/` is. Its `lib/api.ts` keeps the course's names (`api()`, `ApiError` with its `kind`) but sends every request through this app's client, so each carries the token, renews the session once on a 401 and sends `X-Time-Zone`. An ended session takes its messages with it, so a message such as "Product archived." and its Restore button never reach whoever signs in next (R46).
