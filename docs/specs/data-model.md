# Data model

Part of the [Accountable spec](../spec.md). The tables, their columns and the rules for storing data.

SQLite, in WAL mode with foreign keys on, through SQLAlchemy Core tables, with Alembic migrations in batch mode. Ids are integers. Times are stored in UTC and shown in the computer's time zone, and dates without a time are stored as ISO dates. "Today" is the computer's own date. Money is stored as whole cents in an integer, so totals have no rounding error.

**organizations:** `id`, `name` (required), `website`, `industry` (free text), `notes`, `created_at`, `updated_at`.

**contacts:** `id`, `name` (required), `email`, `phone`, `job_title`, `organization_id` (may be null), `status` (`lead`, `qualified` or `customer`; default `lead`), `created_at`, `updated_at`.

**deals:**
- `id`, `name` (required);
- `organization_id` (null only after Concern 1);
- `main_contact_id` (may be null);
- `stage` (`new`, `qualified`, `proposal`, `negotiation`, `won` or `lost`);
- `value_cents`;
- `probability` (0–100);
- `close_date` (the expected date while open, the actual date once closed; required once closed);
- `position` (a real number that orders cards within a column);
- `created_at`, `updated_at`.

**activities:**
- `id`;
- `kind` (`note`, `call`, `email`, `stage_change` or `status_change`);
- `description` (for notes, calls and emails);
- `details` (JSON, for system entries, such as `{"from": "proposal", "to": "negotiation"}` or `{"to": "customer", "deal_id": 7, "deal_name": "…"}`);
- `contact_id`, `deal_id` (at least one is set);
- `occurred_at`;
- `follow_up_date`, `follow_up_done` (for notes, calls and emails only);
- `created_at`.

**settings:** `key`, `value`. This holds `dashboard_range` and `color_mode` (`light` or `dark`, and `light` when unset).

Organizations, contacts and deals also keep:
- a `name_key`, the folded name (lower case, no accents), so names sort as people expect: "Álvaro", "beta", "Zulu";
- a `search_text`, a folded copy of their own text fields, so searching needs no raw SQL. Searches that match a linked record's name join to that record, so a rename is found at once.

Rules:

- **Deal activities on the contact's timeline.** An activity logged on a deal with "Also show on the contact's timeline" ticked stores both `deal_id` and the deal's main contact at that moment as `contact_id`.
  - A contact's timeline shows every activity whose `contact_id` is that contact.
  - "Show deal activity" off hides the entries that also have a `deal_id`.
  - If the deal's main contact changes later, past activities stay with the person they happened with.
- **Card order.** Dropping a card between two others gives it a `position` halfway between theirs. When the gap falls below 1e-6, the column is renumbered within the same transaction.
- **One writer at a time.** Each request is one transaction, committed before the response is sent. A request that may write starts with `BEGIN IMMEDIATE`, so a second save waits for the first instead of failing; reads never wait.
