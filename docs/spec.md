# Spec: Accountable

This spec describes Accountable as it stands today: the problem it solves, what it does, how it looks and how it's built. It is the authority on what the product does. When code and this spec disagree, one of them is wrong.

Each change has its own folder, `docs/changes/<branch name>/`, with its `intent.md` and `plan.md`. A change that alters the product updates this spec in the same branch, so that once it merges the spec describes the product with the change. The folders of past changes are history: everything they decided is written here.

Requirements have ids (R1, R2…) that code and tests cite, so an id never changes or gets reused, and a new requirement takes the next free number. Code comments also cite "Concern 1" to "Concern 8" and the MVP build's "Risk 1" to "Risk 22": section 9 says what each one means today.

The stack is in `docs/TECH_STACK.md`. How to install, run, reset and test is in `docs/STATUS.md`.

## 1. Overview

### The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for one salesperson, running on their own computer, like a private Salesforce that does the everyday CRM essentials really well. It is sharp, modern and professional, and a pleasure to use.

It has five sections:

- **Dashboard**, the landing page: how sales are going at a glance, over a range the user picks. Revenue and deals won by month, the open pipeline and its expected revenue, a sales funnel, recent activity, and follow-ups coming up or overdue.
- **Organizations**: the companies we do business with. Each one's page shows its contacts and deals.
- **Contacts**: the people we deal with, leads and customers included, with a filter by status. Each one's page shows their organization, their deals and a timeline of everything that has happened with them.
- **Deals**: the potential sales, with each one's stage, value and close date. Each one's page shows its details and its timeline. A deal still open after its expected close date stands out.
- **Pipeline**: the deals as cards on a board, one column per stage, Won and Lost included. Dragging a card changes its stage or its place in the column.

It works with four kinds of record:

- **Organization**: a company we do business with. It has many contacts and many deals.
- **Contact**: a person we deal with, with a status: lead, qualified or customer. A lead is a contact with the lead status, so there's no separate list of leads.
- **Deal**: a potential sale, at one of six stages (New, Qualified, Proposal, Negotiation, Won or Lost), with a value in US dollars, a probability of close and an expected or actual close date.
- **Activity**: something that happened, or needs to happen, with a contact or a deal: a note, a call or an email, with an optional follow-up date. Stage changes and status changes appear on timelines as activities too.

### Who uses it

One salesperson, every day, on their own computer. The rest of the sales team joins later. No other systems are involved.

### Ground rules

- It runs locally on Mac, Linux and Windows: `npm install` once, then `npm run dev`. It needs no internet connection to use.
- Every change is kept, through a refresh and a restart.
- It is in English, with US-style dates and numbers, and every amount in US dollars.
- It has a light mode, the default, and a dark mode, chosen with a toggle on every page (R45). It is designed for a laptop or desktop screen.
- The look follows Accountable's brand guidelines, which take priority over any general design guidance.
- It comes with realistic sample data, so every screen looks alive the first time it starts, and one command puts the sample data back.
- The kind of business and its scale are left open on purpose. The sample data covers a mix of industries and deal sizes, and the app stays quick with thousands of records (R42).

### Not in the product yet

Sign-in, user accounts, several people sharing the same data and a record of who did what; making it available beyond the computer it runs on; following the computer's own light or dark setting; a phone layout; AI features; email, calendar or phone integrations; currencies other than US dollars; Spanish or any other language (interface, dates and numbers, and sample data); reports beyond the dashboard; tags and custom fields; changing the pipeline stages; importing and exporting data.

## 2. Requirements

### General

- **R1** `npm run dev` starts the API and the web app together on Mac, Linux and Windows. The web app runs at http://localhost:5173 and the API on port 8000. `ACCOUNTABLE_WEB_PORT` and `ACCOUNTABLE_API_PORT` change the ports. The first time, `npm install` is needed; `uv run` installs the Python packages by itself on first use. Those steps need the internet, and the app never does after that.
  - Both servers listen on 127.0.0.1 only. The app opens only at `localhost` or `127.0.0.1`; any other name for the computer gets "Accountable only answers on this computer. Open it at http://localhost:5173." with the web app's own port.
- **R2** On first start, with no database file, the backend creates the database and loads the sample data. An existing database is left as it is.
- **R3** Every change is saved to the database as soon as it's made. There is no Save step beyond each form's own button. Every change is still there after a refresh and after a restart. Two saves made at the same moment both succeed: the second waits for the first.
- **R4** `npm run seed` asks the user to type `yes`, then replaces all data with the sample data. It works while the app is running, and never deletes the database file.
- **R5** Each test run uses a database of its own and never touches the user's data.
- **R6** Out of scope: everything listed under "Not in the product yet" in section 1.

### Tables (Organizations, Contacts, Deals)

- **R7** Every table has:
  - a search box that matches as the user types (after a 200 ms pause), ignoring case and accents, so "Mexico" finds "México". Every word typed must match. It matches the text columns shown: Contacts also match their organization's name and their status, and Deals their organization's name, their main contact's name and their stage;
  - columns that sort when their heading is clicked, with a second click reversing the order. Names sort ignoring case and accents: "Álvaro", "beta", "Zulu";
  - an "Add" button;
  - Edit and Delete on each row;
  - 25 rows per page, with paging. When a delete empties the last page, the table goes back to the new last page.

  The search, sort, page and filter are kept in the page's address, so a refresh keeps them.
- **R8** Clicking a row's name opens the record's page.
- **R9** The Contacts table has a status filter: All, Lead, Qualified or Customer. The Deals table has a stage filter: All or one of the six stages.
- **R10** In the Deals table and on pipeline cards, an open deal whose expected close date is before today shows a "Late" badge.
- **R11** A table with no rows shows an empty state with an Add button. A search with no results says so and offers to clear the search.

### Records and validation

- **R12** These fields are required. Everything else is optional.
  - Organization: name. It also has a website, an industry (free text) and notes.
  - Contact: name. It also has an email, a phone, a job title, an organization and a status (Lead by default).
  - Deal: name, organization, value and stage. It also has a main contact, a probability and a close date. A Won or Lost deal's close date can be changed but not removed ("Enter the date it closed").
  - Activity: type, description, and a contact or a deal.

  A deal left without an organization (Concern 1) shows "No organization" and asks for one the next time it's edited.
- **R13** An email, when given, must be a valid address.
- **R14** A value is a whole or decimal number of US dollars, 0 or more, with at most two decimal places. A probability is a whole number from 0 to 100.
- **R15** A form shows its errors beside each field and keeps what the user typed. A form that's missing several required fields names all of them at once.

### Record pages

- **R16** An organization's page shows its details, its contacts and its deals. The page also has Add contact and Add deal buttons, which create the record already linked to this organization.
- **R17** A contact's page shows:
  - their details, their organization (as a link) and their deals;
  - their timeline, with a "Show deal activity" switch, on by default;
  - a "Log activity" button;
  - an "Add deal" button, which opens the deal form with this contact as main contact and their organization chosen. For a contact with no organization, the form asks for one and keeps the contact.
- **R18** A deal's page shows:
  - its details, its organization and its main contact;
  - its stage, probability and close date;
  - its timeline and a "Log activity" button.
- **R19** Timelines are newest first. They show notes, calls, emails, stage changes ("Moved from Proposal to Negotiation", "Created in Won") and status changes ("Became a customer: [deal] won", "Status changed from Lead to Qualified"), each with its date and time. Changing a contact's status in their edit form adds a status-change entry.

### Activities and follow-ups

- **R20** An activity is a note, a call or an email. It has:
  - a description;
  - when it happened (now by default);
  - an optional follow-up date;
  - a "Done" flag for the follow-up.

  Activities can be edited and deleted. Stage-change and status-change entries can't.
- **R21** When an activity is logged on a deal with a main contact, an "Also show on the contact's timeline" box appears, ticked by default. Ticked, the activity also shows on that contact's timeline (see the rules in section 3).
- **R22** A follow-up that isn't done is "Overdue" if its date is before today, and "Upcoming" otherwise. It shows on the dashboard until it's marked done.

### Stages, pipeline and automatic changes

- **R23** Each stage has a default probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% and Lost 0%. `GET /api/stages` gives them, and the frontend never works one out itself.
  - Any change of stage sets the deal's probability to the new stage's default.
  - On an open deal, a probability set by hand is kept until the stage changes.
  - In the deal form, changing the stage fills in that stage's default, which the user can still change. Changing the stage back gives back the deal's own probability. If a request changes the stage and sends a probability different from the deal's old one, the typed probability is kept; otherwise the default applies.
  - Won and Lost deals always have 100% and 0%, and the form locks the field.
- **R24** Every change of stage, whether by drag, edit or reopening, adds a stage-change entry ("Moved from Proposal to Negotiation") to the deal's timeline and to the dashboard's recent activity.
- **R25** Moving a deal to Won or Lost sets its close date to today. The date can still be changed, but not removed. A close date typed in the same edit as the move is kept; left blank, it becomes today.
  - A deal created at Won or Lost is treated like a move: no close date means today, Won makes the main contact a customer, and the timeline gets one "Created in Won" (or Lost) entry.
- **R26** Moving a deal to Won makes its main contact a customer if they aren't one already. That adds a status-change entry to the contact's timeline: "Became a customer: [deal] won".
- **R27** Moving a Won or Lost deal back to an open stage keeps its close date, and the contact stays a customer. Its stage and probability change as for any move, and its timeline logs it.
- **R28** The pipeline has six columns in stage order. Each column header shows:
  - the column's deal count;
  - its total value;
  - its expected revenue (each deal's value times its probability).

  Above the board, three boxes show the open deals' count, total value and expected revenue (Won and Lost left out). Every figure updates as soon as a card moves: while the save is on its way, the moved deal counts at its new stage's default probability.
- **R29** Cards can be dragged:
  - to another column, which changes the stage;
  - within a column, which changes the order.

  A card can be dropped anywhere in a column, and it stays where it was dropped after a refresh. A drag starts only after the pointer moves 6px, so a click on a card opens the deal. Dragging also works with the keyboard: Space to pick up, the arrow keys to move, Space to drop, Escape to cancel. Enter opens the deal.
- **R30** Each open column has an "Add deal" button. It opens the deal form with that stage set, and the new card goes to the top of the column.
- **R31** If a deal's stage changes through its edit form, the deal goes to the top of its new column.
- **R32** If saving a drag fails, the card goes back to where it was and an error message says why.
- **R43** The board has a search box that shows only the cards whose deal name, organization or main contact match, ignoring case and accents. The column and board totals still count every deal.
- **R44** The open columns hold every open deal. The Won and Lost columns hold the deals closed in the last 90 days, say so ("Closed in the last 90 days"), and end with "View all in Deals", which opens the Deals table filtered to that stage. Every column draws its first 50 cards, with "Show 50 more" for the rest; its totals still count every deal it holds. A card dragged or dropped past a column's first 50 stays drawn.

### Deleting

- **R33** Delete always opens a dialog that names the record.
  - With no linked records, the dialog offers Delete and Cancel.
  - With linked records, it lists them by kind and name and offers four choices:
    - **Delete everything**: the record and every record linked to it;
    - **Delete only this record**, which keeps the linked records but unlinks them;
    - **Choose which to delete**, a checklist with every linked record unticked; the ticked ones are deleted and the rest stay, unlinked;
    - **Cancel**.

  The dialog does exactly what was chosen, in a single database transaction. What each choice will do is worked out by the backend, never by the dialog.
- **R34** The linked records are:

  | Record | Linked records | What "keep" does |
  |---|---|---|
  | Organization | its contacts, its deals | sets their organization to none (Concern 1) |
  | Contact | deals where they're the main contact, activities on their timeline | sets the deals' main contact to none; activities follow Concern 2 |
  | Deal | its activities | activities follow Concern 2 |

  "Delete everything" on an organization also deletes the activities of the contacts and deals it deletes. Deals at other organizations whose main contact it deletes are kept, with no main contact, and the dialog lists them as losing their main contact.
- **R35** After a delete, the user goes back to the table, and a message says what was deleted, such as "Deleted Acme and 4 linked records".

### Dashboard

- **R36** The dashboard has a range picker: Last 3 months, Last 6 months, Last 12 months, or This year. The default is Last 6 months, and the choice is remembered. If saving the choice fails, the picker goes back to the saved range and a message says "Couldn't save the range: …".
  - "Last N months" means the N calendar months ending with this month.
  - "This year" runs from January to this month.
  - Months and days are the computer's own, not UTC.
- **R37** These figures follow the range:
  - revenue won and deals won (by close date), each with its change from the previous period of the same length;
  - win rate (Won ÷ (Won + Lost) for deals closed in the range), with its change;
  - a line chart of revenue won by month;
  - a bar chart of deals won and lost by month;
  - the funnel: the value of the deals created in the range that reached each stage (Concern 6, Risk 1).
- **R38** These figures are current and ignore the range:
  - open pipeline value, deal count and expected revenue;
  - the pipeline visual;
  - recent activity (the last 10 timeline entries of any kind);
  - follow-ups (every one not yet done, overdue first, then by date). The follow-ups list shows the first 8 with "Show all (N)", which expands the list in place, and each has a "Done" checkbox.
- **R39** Every dashboard figure matches the data. When the user returns to the dashboard after marking a deal won or adding a follow-up, the dashboard shows the change. Every month in the range is shown, with 0 where nothing happened, and a figure that can't be worked out (such as a win rate with no closed deals) shows "–".

### Formats

- **R40** The app is in English. Dates and numbers are formatted by the browser's `Intl` with `en-US`, in one shared module:

  | | Example |
  |---|---|
  | Date | Dec 2, 2026 |
  | Date and time | Dec 2, 2026, 3:30 PM |
  | Money | $1,234,567.50 |
  | Short money (charts and tiles) | $1.2M |
  | Percent | 25% |
  | A figure that can't be worked out | – |

  Every amount is in US dollars. Amounts in tables and on cards show whole dollars, and record pages show cents, including their lists of linked deals.
- **R41** Stage-change and status-change entries are stored as data (from, to), not as sentences, and the frontend writes the sentence. This keeps the door open for other languages.

### Color mode

- **R45** The app has a light mode and a dark mode. Light mode is the default.
  - A toggle at the right end of the top bar switches between them on every page, at once and without a reload. It is an icon button: a moon in light mode, labelled "Switch to dark mode", and a sun in dark mode, labelled "Switch to light mode". The label is also its tooltip.
  - Everything follows the mode: pages, panels, tables, forms, charts and their tooltips, the pipeline board, dialogs and toasts.
  - The choice is saved in the database, in the settings table, like the dashboard range, so it is kept through a refresh and a restart. The browser also keeps a copy, read before the first paint, so a page opens in the saved mode with no flash of the other one. When the two differ, the database wins and the copy is updated.
  - Until the saved mode has loaded, the toggle shows the browser's copy and can't be used, so a failed save always has a saved mode to go back to.
  - Quick clicks are saved one at a time, in the order they were made, and the screen never shows an older choice while a later one is saving.
  - If saving the choice fails, the app goes back to the saved mode and a message says "Couldn't save the color mode: …".
  - `npm run seed` puts the mode back to light, as it does the dashboard range.
  - The app doesn't follow the computer's own light or dark setting.

### Speed

- **R42** With 5,000 contacts, 5,000 deals and 20,000 activities:
  - each table opens, searches and sorts in under 1 second;
  - the dashboard loads in under 1 second;
  - a drag on the board saves without visible lag.

## 3. Data model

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

## 4. API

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

## 5. Design

### Brand

The look follows the brand skill. When anything below disagrees with the brand skill, the brand skill wins.

**Fonts**, bundled with `@fontsource` so the app works offline (Concern 8):
- Instrument Sans for headings and body text.
- Instrument Serif for the one accent line on the dashboard, a greeting that follows the time of day, such as "Good morning".
- JetBrains Mono for amounts, percentages, counts and dates in tables, on cards and in the dashboard figures, with tabular figures so columns line up.

**Design tokens**, as CSS custom properties in `frontend/src/styles/tokens.css`, the one place colors are defined. Each token has a light value and a dark value, and the dark values apply when the page's root element has `data-theme="dark"`. Everything else, charts and stage colors included, takes its colors from the tokens and never writes a color out. Light mode keeps exactly the values it had before dark mode. Dark mode follows the brand skill: a `#04232E` page, black panels and cards, and Sea Mist `#CDD8DB` text, with the brand colors lightened for text instead of darkened.

Text and brand colors:

| Token | Light | Dark | Use | Contrast, light | Contrast, dark |
|---|---|---|---|---|---|
| `--page` | `#F0F4F5` | `#04232E` | page background | | |
| `--panel` | `#FFFFFF` | `#000000` | panels, cards, dialogs and toasts (rounded 12px, no outline, a soft shadow) | | |
| `--ink` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | text, the Won stage, the current menu pill | 12.08:1 on white | 14.44:1 on black, 11.24:1 on page |
| `--ink-muted` | `#4F6F7A` | `#8BA3AB` | secondary text | 5.40:1 on white, 4.88:1 on page | 7.92:1 on black, 6.17:1 on page, 5.12:1 on a pipeline column |
| `--on-ink` | `#FFFFFF` | `#04232E` | text on an ink fill: the current menu pill, the Won funnel bar | 12.08:1 | 11.24:1 |
| `--on-color` | `#FFFFFF` | `#FFFFFF` | text on Cerulean Deep and Raspberry Deep, the thumb of a switch that is off | see those | see those |
| `--on-bright` | `#073B4C` Midnight | `#073B4C` Midnight | text on Sea Green, Marigold and Coral fills: primary buttons, the chosen range, funnel bars. The brand gives these fills Midnight text in both modes, while `--ink` turns Sea Mist in dark mode. | 6.40:1 on Sea Green, 7.46:1 on Marigold, 5.13:1 on Coral | the same |
| `--sea-green` | `#06D6A0` | `#06D6A0` | primary buttons (`--on-bright` text), the chosen range, chart series 1 | | |
| `--sea-green-text` | `#04785A` | `#4FE3BB` | Sea Green as text or small icons, the greeting, rising figures, switches and checkboxes that are on | 5.47:1 on white | 13.04:1 on black, 10.15:1 on page |
| `--marigold` | `#FFC145` | `#FFC145` | chart series 2, highlights (`--on-bright` text) | | |
| `--marigold-text` | `#8F6100` | `#FFD27A` | Marigold as text | 5.42:1 on white | 14.75:1 on black |
| `--coral` | `#F78C6B` | `#F78C6B` | chart series 3 (`--on-bright` text) | | |
| `--coral-text` | `#B5492A` | `#FFA285` | Coral as text | 5.31:1 on white | 10.76:1 on black |
| `--cerulean` | `#118AB2` | `#118AB2` | information, chart series 4 | | |
| `--cerulean-deep` | `#0C7191` | `#0C7191` | info fills and the Negotiation funnel bar, with white text | 5.55:1 with white | 5.55:1 with white |
| `--cerulean-text` | `#0C7191` | `#5EC3E6` | links, "Due" badges, focus and selected outlines | 5.55:1 on white | 10.42:1 on black, 8.11:1 on page |
| `--raspberry` | `#EF476F` | `#EF476F` | Lost, alerts, chart series 5 | | |
| `--raspberry-deep` | `#C93357` | `#C93357` | "Late" and "Overdue" badges, delete buttons, the late card's outline (white text) | 5.13:1 with white | 5.13:1 with white |
| `--raspberry-text` | `#C93357` | `#FF7D9B` | errors and the outline of a field in error, falling figures, the delete icon on hover | 5.13:1 on white | 8.66:1 on black |

Soft fills, lines and shadows:

| Token | Light | Dark | Use | Contrast of its text, light | Contrast of its text, dark |
|---|---|---|---|---|---|
| `--row-hover` | `#F7FAFB` | `#0B1C22` | a table row under the pointer | 5.15:1 muted | 6.59:1 muted |
| `--field-quiet` | `#E9EEF0` | `#14313B` | Lead pills, read-only fields | 10.32:1 ink | 9.42:1 ink |
| `--sea-green-soft` | `#DCF7EE` | `#062A20` | Customer pills, "Done" badges | 4.84:1 | 9.59:1 |
| `--marigold-soft` | `#FFF3D6` | `#2B2209` | Qualified pills | 4.91:1 | 11.05:1 |
| `--cerulean-soft` | `#E6F3F7` | `#06293A` | "Due" badges | 4.89:1 | 7.52:1 |
| `--cerulean-faint` | `#F3F9FB` | `#071F28` | the chosen option card in the delete dialog | 11.36:1 ink | 11.69:1 ink |
| `--raspberry-soft` | `#FDF2F5` | `#2D0B14` | the form error box | 4.69:1 | 7.40:1 |
| `--note`, `--note-ink` | `#FFF6E0`, `#5C4300` | `#2B2209`, `#FFD27A` | the delete dialog's notes on what else happens | 8.64:1 | 11.05:1 |
| `--line` | `#D5E0E3` | `#2F4C57` | outlines of fields, option cards and secondary buttons | | |
| `--line-strong` | `#9FB3BA` | `#6A858E` | radio rings, the revenue chart's hover line | | |
| `--grid` | `#E3EAEC` | `#1F3F4A` | chart grid and axis lines, row dividers, the probability bar's track | | |
| `--chart-hover`, `--chart-hover-line` | Midnight at 5%, `#CCCCCC` | Sea Mist at 6%, `#1F3F4A` | the band behind the hovered month in the won and lost chart, and its outline (Recharts' own `#CCC` in light mode) | | |
| `--tooltip` | `#FFFFFF` | `#14313B` | chart tooltips, a step lighter than the black panel in dark mode so they stand out | 12.08:1 ink | 9.42:1 ink |
| `--column` | `#E5ECEE` | `#0D3240` | pipeline columns | | 9.33:1 ink |
| `--column-closed` | `#EAEFF0` | `#092B37` | the Won and Lost columns | | 10.22:1 ink |
| `--column-button`, `--column-button-hover` | white at 55% and 60% | black at 40% and 50% | "Show 50 more", and "+ Add deal" under the pointer: a see-through step toward the panel color | 4.99:1 muted, 11.26:1 ink | 6.47:1 muted, 12.36:1 ink |
| `--switch-off` | `#C5D3D7` | `#3B5862` | a switch that is off | | |
| `--switch-thumb-on` | `#FFFFFF` | `#073B4C` Midnight | the thumb of a switch that is on, over its Sea Green Text track | 5.47:1 | 7.50:1 |
| `--overlay` | Midnight at 35% | black at 60% | behind a dialog | | |
| `--toast-ink`, `--toast-line` | `hsl(0, 0%, 9%)`, `hsl(0, 0%, 93%)` | `#CDD8DB`, `#2F4C57` | toast text and outline, through Sonner's own variables. The light values are Sonner's, as before dark mode. | 17.94:1 on white | 14.44:1 on black |
| `--shadow`, `--shadow-card`, `--shadow-lift`, `--shadow-dialog` | Midnight at 5% to 25% | black at 40% to 60% | panels, cards, a dragged card, dialogs | | |
| `--focus` | Cerulean Deep at 55% | `#5EC3E6` at 70% | the focus ring | | |

The ratios are worked out with the WCAG formula (Concern 4). Every text and background pair in the app reaches 4.5:1 in both modes, stage pills and the form error box included, and a unit test (`frontend/src/styles/tokens.test.ts`) works each pair out from the token file, in both modes. It also checks that the thumb of a switch that is on reaches 3:1 against its track, WCAG's rule for things that aren't text. The same test checks that every token has a light and a dark value and that no other file in `frontend/src` writes a color out.

**Rules:**
- No border on one edge of a panel, and no single line across the top of the page.
- Gradients only in chart area fills, and lightly there.
- Stage colors follow the brand's order (Concern 3): New is Sea Green, Qualified Marigold, Proposal Coral, Negotiation Cerulean, Won the ink color (Midnight, or Sea Mist in dark mode) and Lost Raspberry. Each stage always appears as a color dot plus its name, never color alone. A stage pill is the stage's color at 9% over the panel, with the stage's text token as its text.

**Tone:** plain words and short labels, such as "Add deal", "Log activity", "Mark done", "Delete everything". No exclamation marks. Money always appears with its currency.

### Layout

- The page fills a laptop or desktop screen, at least 1280px wide. Content is up to 1440px wide and centered.
- **Top bar:**
  - The Accountable wordmark on the left.
  - The five sections in the middle. The current one is a filled ink pill with `--on-ink` text (Midnight with white text, or Sea Mist with page-colored text in dark mode), with no underline.
  - The color mode toggle on the right (R45).
- Each page has its title on the left and its main action (an Add button) on the right, with panels below.

### Screens

- **Dashboard.**
  - **Row 1, a hero panel.** On the left:
    - the greeting in Instrument Serif, in Sea Green Text, and today's date;
    - Revenue won for the range as a large mono figure, with its change from the previous period of the same length;
    - four small figure boxes on the page color: Deals won and Win rate (each with its change), Open pipeline (with its deal count) and Expected revenue.

    On the right, the revenue line chart, with the range picker above it. The range picker is a segmented control, with the chosen range in Sea Green. The current month, still in progress, is drawn dashed. The best month is labelled directly, with a bigger dot. The axis goes up in 4 even steps to 10% above the best month, rounded to 1, 2, 2.5 or 5 × 10ⁿ.
  - **Row 2, three panels of the same height:**
    - Open pipeline: one stacked bar of the open stages in stage colors, with 2px gaps between them, then a list of each stage's value, deal count and probability, then the total open value and the expected revenue.
    - Sales funnel: one bar per stage, centered and narrowing, each showing the stage name and value, with "74% carried on" between them. Won is the ink color with `--on-ink` text, and Negotiation is Cerulean Deep with white text, since Midnight on Cerulean fails contrast.
    - Deals won and lost: grouped bars by month, Sea Green and Raspberry, with a legend and the won count above each bar.
  - **Row 3, two panels:**
    - Follow-ups, in two groups, Overdue and Coming up. Each follow-up has a checkbox, its text, the record it belongs to and a badge: Raspberry Deep "Overdue Nov 27" or a soft Cerulean "Due Dec 3".
    - Recent activity: each entry has an icon, or a stage-color dot for stage changes, then its text, a muted line naming its deal and contact, and when it happened. System entries are in muted text.
  - Every chart has a legend or direct labels, labels on its axes and a tooltip that gives the exact value. Every panel has an empty state for a database with nothing in it.
  - Charts take their colors from the tokens, so their grid lines, axes, labels and tooltips follow the mode. The series keep their brand colors in both modes.
- **Tables.**
  - The search box and any filters sit above the table.
  - The table sits in a panel, with header labels in muted text and amounts right-aligned in mono.
  - Edit and Delete appear as icon buttons with labels for screen readers.
  - Status and stage appear as soft-colored pills with text.
- **Record pages.** Two columns:
  - On the left, a panel with the details and an Edit button, then the linked-records panels.
  - On the right, the timeline panel, with "Log activity" at its top.
  - In the timeline, each entry has an icon for its kind, the text, the time, and Edit and Delete for notes, calls and emails. System entries are quieter: muted text and a small stage-color dot.
- **Pipeline.**
  - **Header row:** the page title, then three small panel-colored boxes for Open deals, Total value and Expected revenue. On the right are the search box and the Add deal button.
  - **Columns:** six soft columns (`--column`, with Won and Lost in `--column-closed`, a step closer to the page color). They scroll sideways if the screen is too narrow.
  - **Column header:** a stage-color dot, the stage name, and the count in a small panel-colored pill. Below that, the Value and Expected figures sit side by side, each with its label above it. Won and Lost show Value only, with "Closed in the last 90 days".
  - **Cards** are panel-colored, white or black by mode, with 14px padding and 10px between cards. Each card shows:
    - the deal name and the organization;
    - the value in mono, with the close date on the same line, or a "Late" badge;
    - a thin probability bar in the stage's color, with "50% likely" and the main contact below it. A late card shows "Was due Nov 20" instead of the contact.

    A late card also has a 2px Raspberry Deep outline. Won and Lost cards leave out the probability bar.
  - **Column foot:** "Show 50 more" when the column holds more cards than it draws, "+ Add deal" at the foot of each open column, and "View all in Deals" under Won and Lost.
  - **Dragging:** a dragged card lifts straight up with a shadow, without tilting. The other cards slide aside to show where it will land. Nothing on the board is ever an empty box: no gap is left once the drag ends, and none is shown when nothing is being dragged.
- **Dialogs.** Forms and the delete dialog are centered modal dialogs.
  - They keep focus inside, Escape closes them, and focus returns to the button that opened them.
  - The delete dialog lists linked records grouped by kind, with counts. It shows its three choices as large option cards, and the checklist appears under "Choose which to delete". It says which activities will go too and which deals will lose their main contact. The confirm button is Raspberry Deep and names the action, such as "Delete 3 records".
- **Messages.** Short toasts at the bottom right confirm saves and deletes and explain errors. They follow the color mode.

### Accessibility

- WCAG 2.1 AA for text contrast in both modes, as the token tables show. A unit test checks it.
- Every control works from the keyboard, focus is always visible, and every icon button has a label. The color mode toggle's label says what it will do.
- Charts have a summary for screen readers, and the figures they show are also on the screen as text.

### Mockup

The screens above follow mockup **D, Combined** (`docs/mockups/d-combined/`), chosen by the owner on 2026-12-02: the structure and charts of B (Midnight) in the look and colors of A (Ledger). From B it takes the hero panel beside the revenue chart, the stacked pipeline bar, the stepped funnel, the grouped follow-ups and the cards with a probability bar; from A, the light page, the white panels, the pill menu and the soft grey columns. Mockups A, B and C stay in `docs/mockups/` for reference. Dark mode has no mockup: it keeps mockup D's layout with the brand skill's dark surfaces. `docs/screenshots/` has the app's own dashboard and pipeline at 1440px, in light mode.

The app matches mockup D in layout, spacing, color and type, not number for number: its figures come from the sample data.

## 6. Libraries

The libraries are popular and well maintained. None of them is hand-rolled.

**Frontend:**
- React Router for pages.
- TanStack Query for data and caching, including the board's optimistic moves.
- TanStack Table for the tables.
- dnd-kit (`@dnd-kit/core` and `@dnd-kit/sortable`) for the pipeline, including keyboard dragging.
- Recharts for the charts.
- React Hook Form with Zod for forms.
- Radix UI primitives for dialogs, switches, popovers and the range picker.
- Sonner for toasts.
- `@fontsource` for the fonts.

**Backend:**
- FastAPI and Pydantic, with `email-validator` for emails.
- SQLAlchemy Core.
- Alembic.

**Tests:**
- Vitest and Testing Library.
- pytest with FastAPI's test client.
- Playwright Test, using the installed Google Chrome.

## 7. Sample data

One sample data file, in English (`backend/accountable/seed/sample_data.py`). Every company and person is made up, with no real brands.

- **16 organizations**, across software, manufacturing, retail, healthcare, logistics, education, hospitality and professional services. One, "Casa Solana México", has an accent for the search.
- **45 contacts**: about half leads, a quarter qualified and a quarter customers. A few have no organization.
- **52 deals**, with values from $2,000 to $250,000:
  - every stage represented;
  - won and lost deals spread over the past 12 months, so every range shows data;
  - open deals expected to close over the next 4 months;
  - 3 or 4 late deals;
  - a full stage history for every deal.
- **About 150 notes, calls and emails**: 5 overdue follow-ups, 6 due in the next two weeks, some done, and a few deal activities kept off the contact's timeline.

Dates are stored relative to the day of seeding, so the data looks current whenever it's loaded, and the late deals and overdue follow-ups stay late and overdue. Won and lost deals are placed "so many months ago, on such a day of the month", so no calendar month is skipped.

`backend/accountable/seed/volume.py` fills a separate database with the R42 volumes, to test and try the app at that size. It refuses to write to the app's own database.

## 8. Testing

`npm test` runs pytest, then Vitest, then Playwright, every time, prints a PASS or FAIL line for each, and fails if any test failed. A leftover `.only` fails the run.

- **Backend unit tests (pytest, `backend/tests/`):**
  - the rules for stages, card order, deletes and timelines (R23–R27, R29, R31, R33–R35);
  - dashboard figures for each range, against hand-made data with known answers, including an empty database and another time zone;
  - search, sorting, money and validation;
  - every API endpoint, and that the reset endpoint doesn't exist outside test mode;
  - the color mode setting: light when unset, saved and read back, and a PUT of one setting leaving the other as it was;
  - that the seed loads every kind of record and keeps late deals late, and that `npm run seed` does nothing without `yes`;
  - first start, saves that survive a restart, saves made at the same moment, and the local-only host rule;
  - speed: the R42 volumes, with the list, search, sort, pipeline, dashboard and move endpoints under 1 second.
- **Frontend unit tests (Vitest, beside the code):** formatting, the sentences of system entries, the API client's errors, the table, the forms and their errors, the delete dialog's choices, the range picker, the dashboard panels' empty states, the board's search and optimistic moves, the color mode toggle, its fallback when a save fails, its wait for the saved mode and quick clicks saved in order, and the contrast of every text and background pair in the tokens, in both modes.
- **End-to-end (Playwright, `e2e/`),** in the installed Chrome, with their own servers on ports 8100 and 5180 and their own database, each file starting from fresh sample data. Any error in the browser's console fails the test. They cover:
  - starting on the dashboard with sample data in every section, and fonts loaded from the app;
  - add, search, sort, edit and delete in each table, including all three delete choices;
  - the status filter and the linked records on each record page;
  - dragging between and within columns by mouse and keyboard, then refreshing; Won updating the contact; a failed save putting the card back; a full column;
  - timelines, deal activity on the contact, and the switch that hides it;
  - the dashboard's figures for each range, and its response to a won deal and a new follow-up;
  - the color mode toggle, which changes the mode on every section and is remembered after a reload.

Tests don't replace a person: before a change is called done, someone uses what it touched in a real browser, the way a salesperson would, and checks each screen by eye.

## 9. Concerns and risks cited in the code

The MVP's spec opened with eight concerns, and its plan listed risks. Code comments cite them by number. This is what each one means in the product today.

**Concerns**

1. **Deals kept after their organization is deleted.** "Delete only this record" on an organization leaves its deals with no organization. Such a deal shows "No organization" in the table and on its page, and asks for one the next time it's edited (R12, R34).
2. **Activities with nothing left to belong to.** An activity that still has its other link stays on that one. An activity with no link left is always deleted with its record, and the dialog says so ("3 activities will be deleted because they belong only to this deal"). Stage-change and status-change entries always go with their record.
3. **Six stages, five brand colors.** The stages use the brand's order, with Won in the ink color (Midnight, or Sea Mist in dark mode) and Lost Raspberry (section 5).
4. **Contrast.** The brand's white text on Cerulean and Raspberry, and Sea Green, Marigold and Coral on white, fall short of WCAG AA. Small text and filled badges use deeper shades; the brand colors stay for chart marks and large fills, always with the values also shown as text. In dark mode, text uses lighter shades instead, since the deeper ones fall short on black (section 5).
5. **The Won and Lost columns would grow without end.** They show the last 90 days, and every column draws 50 cards at a time (R44).
6. **What the funnel counts.** The value of the deals created in the range that reached each stage, worked out from the stage-change entries (R37, Risk 1).
7. **Language.** English only. Other languages wait for a later change; system entries are stored as data so they can be written in any language (R41).
8. **Fonts with no internet.** The fonts are bundled through `@fontsource`. Nothing loads from the internet at run time.

**Risks from the MVP build**

| Risk | What the product does |
|---|---|
| 1 | The funnel always narrows: a deal counts at every open stage up to the furthest it reached, a won deal at every open stage and at Won, and a lost deal up to the stage it was lost from. |
| 2 | Stage probabilities come from `GET /api/stages`; a probability typed in the same edit as a stage change is kept (R23). |
| 3 | A deal created at Won or Lost is treated like a move (R25). |
| 4 | The Deals table has a stage filter, used by "View all in Deals" (R9, R44). |
| 6 | A click on a card opens the deal; a drag starts after 6px (R29). |
| 7 | Names sort on the folded `name_key` (section 3). |
| 8 | At R42 size, drawing every card lagged, so each column draws 50 at a time (R44). |
| 10 | End-to-end drags move the mouse in small steps (`e2e/drag.ts`), which dnd-kit needs. |
| 11 | Totals change at once through an optimistic update, and a failed save restores the board (R28, R32). |
| 12 | The seed empties and refills the tables in one transaction and never deletes the file. Scripts use no shell syntax, and paths are built with `pathlib`, for Windows (R4). |
| 13 | A figure that can't be worked out is `null` and shows "–"; every month in a range is listed (R39). |
| 14 | "Today" comes from `clock.py`, in the computer's time zone; tests fix it. |
| 15 | `search_text` holds only a record's own fields, and searches join linked records (section 3). |
| 16 | "Delete everything" on an organization keeps deals at other organizations, without their main contact (R34). |
| 17 | A column is renumbered when the gap between two cards falls below 1e-6 (section 3). |
| 18 | The API sends and receives whole cents, and more than two decimal places are refused (R14). |
| 19 | SQLite: Alembic in batch mode, WAL mode, one short transaction per request, `BEGIN IMMEDIATE` for writes (section 3). |
| 20 | Everything stays on this computer: 127.0.0.1 only, and the `Host` check (R1, section 4). |
| 21 | Tests use their own servers and database, and `/api/test/reset` exists only in test mode (R5). |
| 22 | The current month's dashed line is a second series that shares the previous month's point. |

## Known limits

- Expected revenue is rounded to whole cents once per column and once for the board, so a column's figures can differ from the board's by a cent.
- Times in the sample data are in UTC; the app shows them in the computer's time zone.
- Windows is supported by design but hasn't been tested on a Windows machine.
- The browser's copy of the color mode belongs to the address the app is opened at. The first visit at a new port, or at `127.0.0.1` instead of `localhost`, can show light mode for a moment before the saved mode loads.
- `npm run seed` puts the saved mode back to light but can't reach the browser's copy, so if it was dark, the next page opens dark for a moment and then turns light.
