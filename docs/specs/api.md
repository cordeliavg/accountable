# API

Part of the [Accountable spec](../spec.md). The endpoints, their errors, and where the rules behind them live.

The API is JSON under `/api`. During development the Vite server forwards `/api` to FastAPI. Errors come back as `{"error": {"code", "message", "fields"}}`, and the frontend shows each message beside the field it names. Lists answer `{items, total, page, page_size}`, 25 per page by default and at most 100.

| Method and path | Purpose |
|---|---|
| `GET/POST /api/organizations`, `GET/PATCH /api/organizations/{id}` | list (with `q`, `sort`, `order`, `page`, `page_size`), create, read with its contacts and deals, update |
| `GET/POST /api/contacts`, `GET/PATCH /api/contacts/{id}` | list (also `status` and `organization_id`), create, read with organization, deals and timeline (`deal_activity=true\|false`), update |
| `GET/POST /api/deals`, `GET/PATCH /api/deals/{id}` | list (also `stage`), create, read with timeline, update (stage changes go through the same rules as a move) |
| `POST /api/deals/{id}/move` | `{stage, before_id, after_id}`: changes stage and place in one transaction, adding the timeline entries and the contact change |
| `GET /api/pipeline` | every open deal, plus Won and Lost from the last 90 days, by column, with totals |
| `POST /api/activities`, `PATCH/DELETE /api/activities/{id}` | log, edit and delete notes, calls and emails. A `null` for `follow_up_done` in an edit means "no change". Stage-change and status-change entries can't be edited or deleted here. |
| `GET /api/{kind}/{id}/links` | what a delete would affect, for the dialog |
| `POST /api/{kind}/{id}/delete` | `{mode: "all" \| "only" \| "some", delete_ids, dry_run}`: carries out the choice, or with `dry_run: true` says what it would delete without doing it |
| `GET /api/dashboard?range=3m\|6m\|12m\|ytd` | every dashboard figure in one call; a figure that can't be worked out is `null` |
| `GET/PUT /api/settings` | dashboard range and color mode. A PUT changes only the settings it is sent, refuses a body with neither, and answers with both. |
| `GET /api/stages` | each stage's key, name, default probability and whether it's closed |
| `GET /api/health` | a health check |
| `POST /api/test/reset` | puts the sample data back. It exists only when `ACCOUNTABLE_TEST=1`. |

The API answers only requests made to `127.0.0.1` or `localhost`, on any port. Any other name in the `Host` header gets a 400 with the code `invalid_host` and no data, so a page on another site can't reach the data by pointing its own domain at this computer (DNS rebinding). Vite's dev server refuses other names too.

The rules about stages, deletes, timelines and the dashboard live in the backend, in `backend/accountable/rules/`, one module per area, so the API and any future client share them. The routers stay thin and call them. The frontend never works out a stage's probability or a delete's effect by itself.
