# Data model

Part of the [Accountable spec](../spec.md). The tables, their columns and the rules for storing data.

Postgres on Supabase for the app. SQLite, in WAL mode with foreign keys on, for the tests and `npm run dev:offline`. Both go through SQLAlchemy Core tables, with Alembic migrations in batch mode, which SQLite needs to change a table. The app uses no SQL that only one of them understands. Ids are integers, apart from people's, which are their Supabase user ids. Times are stored in UTC and shown in the browser's time zone, and dates without a time are stored as ISO dates. "Today" is the signed-in person's own date (R56). Money is stored as whole cents in an integer, so totals have no rounding error.

**organizations:** `id`, `name` (required), `website`, `industry` (free text), `notes`, `created_at`, `updated_at`, `created_by`, `updated_by`.

**contacts:** `id`, `name` (required), `email`, `phone`, `job_title`, `organization_id` (may be null), `status` (`lead`, `qualified` or `customer`; default `lead`), `created_at`, `updated_at`, `created_by`, `updated_by`.

**deals:**

- `id`, `name` (required);
- `organization_id` (null only after Concern 1);
- `main_contact_id` (may be null);
- `stage` (`new`, `qualified`, `proposal`, `negotiation`, `won` or `lost`);
- `value_cents` (0 to 10^14, so up to $1 trillion, as an accepted quote can set it, R94; a BIGINT on Postgres since migration 0004, since an INTEGER there stops at $21,474,836.47);
- `probability` (0–100);
- `close_date` (the expected date while open, the actual date once closed; required once closed);
- `position` (a real number that orders cards within a column);
- `created_at`, `updated_at`, `created_by`, `updated_by`.

**products:** `id`, `name` (required, at most 200 characters), `name_key` (the name with its case folded in any language, for uniqueness, with a unique index, R68), `search_name` (the name folded like the other records' `name_key`, ignoring case and accents, for the top bar's search, R52), `description`, `unit_price_cents` (a big integer, 0 to 10^14), `active` (true until archived), `created_at`, `updated_at`, `created_by`, `updated_by` (both pointing at `users`). Its ids are never reused on SQLite either (`AUTOINCREMENT`), so an old address can't open a different product.

**company_settings:** one row (`id` 1), with `company_name`, `address`, `email`, `phone`, `tax_label`, `tax_rate` (thousandths of a percent, 0 to 100,000, so 8.875% is 8875), `payment_terms_days`, `quote_prefix`, `invoice_prefix`, `invoice_design` (`classic`, `banner` or `ledger`), `accent_color` (`#` and six capital hex digits), `created_at`, `updated_at`, `updated_by` (pointing at `users`). The migration adds the row with the defaults (R79). Since migration 0005, `opening_balance_cents` (a big integer, may be below zero) and `opening_balance_on` (a date), both blank or both set (R119).

**company_logo:** at most one row (`id` 1): `image` (the file's bytes), `media_type`, `width`, `height`, `created_at`, `updated_at`. In the database, because Render's disk keeps nothing (R85).

**number_counters:** `id`, `kind` (`quote` or `invoice`, unique), `last_number`, `created_at`, `updated_at`. A number is taken by adding one to its kind's count inside the document's own save, under the write lock (R80).

**quotes:**

- `id`, `number` (such as `QT-0004`), `deal_id` (required, pointing at `deals`), `status` (`draft`, `sent`, `accepted` or `declined`), `quote_date`, `valid_until`, `subtotal_cents` (a big integer);
- `company_name`, `company_address`, `company_email`, `company_phone`, `tax_label`, `tax_rate` and `prepared_for_organization`, `prepared_for_contact`, `prepared_for_email`: fixed when the quote is sent, or declined as a draft, and blank on a draft, which follows the settings and the deal (R89, R90);
- `sent_on`, `decided_on`;
- `created_at`, `updated_at`, `created_by`, `updated_by` (pointing at `users`).

A unique index on `deal_id` where `status` is `accepted` keeps a deal to one accepted quote (R94). Its ids are never reused on SQLite either (`AUTOINCREMENT`).

**quote_lines:** `id`, `quote_id` (deleted with its quote), `position`, `product_id` (pointing at `products`), `name`, `description`, `quantity`, `unit_price_cents` (a big integer), `created_at`, `updated_at`, with an index on `quote_id, position`. A line keeps the product's name as it was when it was added (R88).

**invoices:**

- `id`, `deal_id` (required, pointing at `deals`, no delete rule, so the database refuses a deal's delete too), `organization_id` (the organization it was issued to, set on issuing, blank on a draft), `status` (`draft`, `issued` or `void`; paid, part paid and overdue are worked out, never kept, R103);
- `quote_id` (the accepted quote it was made from, unique, so a quote has one invoice, R118; blank for the rest);
- `number` (set on issuing, unique), `issue_order` (the count the number took, so Number sorts in the order issued, R114), `bill_to`, `issue_date`, `due_date`;
- `company_name`, `company_address`, `company_email`, `company_phone`, `tax_label`, `tax_rate`, `subtotal_cents`, `tax_cents`, `total_cents` (big integers): copied on issuing, blank on a draft (R108);
- `issued_by`, `voided_by` (pointing at `users`), `voided_at`;
- `created_at`, `updated_at`, `created_by`, `updated_by`.

**invoice_lines:** `id`, `invoice_id` (deleted with its invoice), `position`, `product_id` (pointing at `products`), `name` (the product's name when the line was added), `description`, `quantity`, `unit_price_cents` (a big integer), `created_at`. A line changes only with its draft.

**payments:** `id`, `invoice_id` (pointing at `invoices`), `paid_on`, `amount_cents` (a big integer), `method` (`bank_transfer`, `card`, `check`, `cash` or `other`), `reference`, `created_at`, `created_by`. Never edited (R111).

**bills:** `id`, `organization_id` (the supplier, required, pointing at `organizations`, no delete rule, so the database refuses the supplier's delete too, R133), `bill_number`, `bill_number_key` (the number with its case folded in any language, unique with `organization_id`, R134), `bill_date`, `due_date`, `amount_cents`, `tax_cents` (big integers), `category` (`software`, `contractors`, `travel`, `office`, `marketing` or `other`, checked by the database), `notes`, `paid_on` (blank while unpaid; overdue is worked out, never kept, R136), `created_at`, `updated_at`, `created_by`, `updated_by`. Its ids are never reused on SQLite either (`AUTOINCREMENT`), and Postgres has row-level security on, since migration 0006.

**journal_entries:** `id`, `entry_date`, `kind` (`invoice`, `payment`, `bill`, `bill_payment` or `opening_balance`), `source_id`, `event` (R121), `link` (the page that opens the source), `description`, `document`, `reverses_id` (the entry it reverses, unique, so an entry is reversed at most once), `created_by` (blank for the entries posted for records that already existed, R125, and the sample data), `created_at`. Indexed on `entry_date`, on `kind, source_id` and on `reverses_id`. Never updated or deleted by the app (R123).

**journal_lines:** `id`, `entry_id`, `account` (one of R120's keys, checked by the database), `debit_cents`, `credit_cents` (big integers, exactly one above 0, checked by the database), `created_at`. Indexed on `account` and `account, entry_id`.

The five tables' ids are never reused on SQLite either (`AUTOINCREMENT`), and Postgres has row-level security on, as on the other tables.

**activities:**

- `id`;
- `kind` (`note`, `call`, `email`, `stage_change` or `status_change`);
- `description` (for notes, calls and emails);
- `details` (JSON, for system entries, such as `{"from": "proposal", "to": "negotiation"}` or `{"to": "customer", "deal_id": 7, "deal_name": "…"}`);
- `contact_id`, `deal_id` (at least one is set);
- `occurred_at`;
- `follow_up_date`, `follow_up_done` (for notes, calls and emails only);
- `created_at`, `updated_at`, `created_by`, `updated_by`.

`created_by` and `updated_by` hold a person's id from `users`, and are null for the sample data (R49). They have no foreign key: SQLite can add one to an existing table only by rebuilding it, and `users` rows are never deleted. Every new column may be null, so code from before migration 0002 still inserts rows (R2); an activity's `updated_at` is filled from its `created_at` for the rows that were already there.

**users:** `id` (the person's Supabase user id, a UUID kept as text), `email`, `display_name` (may be null), `created_at`, `updated_at`. A row is added the first time a person's token reaches the backend, and updated when the token's email or display name differs from it (R48). Rows are never deleted, so the names on older records stay.

**user_settings:** `user_id`, `key`, `value`, one row for each person and setting. This holds `dashboard_range` (`6m` when unset) and `theme` (`light`, `dark` or `system`; `system` when unset).

**settings:** `key`, `value`, the shared `dashboard_range` and `color_mode` from before people had their own. Nothing reads or writes it any more. It stays until a later change removes it, so code from before this change still runs on the migrated database (R2).

Organizations, contacts and deals also keep:

- a `name_key`, the folded name (lower case, no accents), so names sort as people expect: "Álvaro", "beta", "Zulu";
- a `search_text`, a folded copy of their own text fields, so searching needs no raw SQL. The top-bar search matches on `name_key` (R52). Searches that match a linked record's name join to that record, so a rename is found at once.

Rules:

- **Deal activities on the contact's timeline.** An activity logged on a deal with "Also show on the contact's timeline" ticked stores both `deal_id` and the deal's main contact at that moment as `contact_id`.
  - A contact's timeline shows every activity whose `contact_id` is that contact.
  - "Show deal activity" off hides the entries that also have a `deal_id`.
  - If the deal's main contact changes later, past activities stay with the person they happened with.
- **Card order.** Dropping a card between two others gives it a `position` halfway between theirs. When the gap falls below 1e-6, the column is renumbered within the same transaction.
- **One writer at a time.** Each request is one transaction, committed before the response is sent. A request that may write first takes the database's write lock, so a second save, from the same person or another, waits for the first instead of failing or interleaving with it; reads never wait. On SQLite the lock is `BEGIN IMMEDIATE`. On Postgres it's an advisory lock held until the transaction ends, which every writing request takes, and which the migrations take too (R2).
- **Who did it.** Every insert sets `created_by` and `updated_by` to the signed-in person, and every update sets `updated_by` and `updated_at`, rows changed by a rule included (R49).
- **Closed to Supabase's own API.** On Postgres, the migrations turn on Row Level Security, with no policies, for every table they create. Supabase's Data API then gives the publishable key nothing. The backend connects as the tables' owner, which Row Level Security doesn't restrict.
