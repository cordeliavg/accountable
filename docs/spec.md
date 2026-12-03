# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design.

## Concerns

The owner answered all eight concerns on 2026-12-02. Nothing is open.

1. **Keeping deals after their organization is deleted.** The intent requires every deal to have an organization, but "Delete only this record" on an organization would leave its deals without one.
   *Decided:* allow it. A deal left without an organization shows "No organization" in the table and on its page, and asks for an organization the next time it's edited.
2. **Activities with nothing left to belong to.** An activity needs a contact or a deal. If its record is deleted and the activity is kept, it has no timeline left to appear on.
   *Decided:* an activity that still has its other link stays on that one. This is a deal activity that also shows on the contact. An activity with no link left is always deleted with its record, and the dialog says so ("3 activities will be deleted because they belong only to this deal"). Stage-change and status-change entries always go with their record.
3. **Six stages, five brand colors.**
   *Decided:* the brand's order. New is Sea Green, Qualified Marigold, Proposal Coral and Negotiation Cerulean. Won is Midnight and Lost is Raspberry.
4. **White text on Cerulean and Raspberry fails contrast.** The brand pairs both with white text, but the ratios are 3.96:1 and 3.62:1, below the 4.5:1 that WCAG AA asks of normal text. Sea Green (1.89:1), Marigold (1.62:1) and Coral (2.35:1) on white are below the 3:1 that charts should meet.
   *Decided:* use deeper shades for small text and filled badges (see Design tokens). Keep the brand colors for chart marks and large fills, and always show the same values as text, so color is never the only way to read them.
5. **The Won and Lost columns grow without end.**
   *Decided:* the Won and Lost columns show deals closed in the last 90 days, with a "View all in Deals" link. Their totals cover what they show. The open columns always show every deal.
   *Amended 2026-12-02, after the Risk 8 measurement:* every column draws its first 50 cards, with "Show 50 more" for the rest. Every open deal is still on the board, the column and board totals still count every deal, and board search still finds any of them. Drawing all 3,333 open cards at R42 size made a drag lag (0.8 s to start, frames up to 0.7 s); the owner chose this over virtual lists.
6. **What the funnel counts.**
   *Decided:* the value of the deals that ever reached each stage, counting deals created in the selected range. It is worked out from the stage-change entries, and the sample data includes that history.
7. **Spanish and the course's checkpoints.** Ed's checkpoint branches are English only.
   *Decided:* the MVP is in English only. Spanish moves to a later intent, and `docs/intent.md` was updated to match.
8. **Fonts with no internet.**
   *Decided:* the fonts are bundled with the app through the `@fontsource` packages. Nothing loads from Google at run time.

## 1. Overview

Accountable is a sales CRM for one salesperson on their own computer. It has five sections: Dashboard, Organizations, Contacts, Deals and Pipeline. It works with four kinds of record (organization, contact, deal and activity), in English, with every amount in US dollars. The stack is in `docs/TECH_STACK.md`.

## 2. Requirements

Each requirement has an id so the plan and the tests can point at it.

### General

- **R1** `npm run dev` starts the API and the web app together on Mac, Linux and Windows. The web app runs at http://localhost:5173, and `ACCOUNTABLE_WEB_PORT` and `ACCOUNTABLE_API_PORT` change the ports. Nothing needs the internet once installed.
- **R2** On first start, with no database file, the backend creates the database and loads the English sample data.
- **R3** Every change is saved to the database as soon as it's made. There is no Save step beyond each form's own button. Every change is still there after a refresh and after a restart.
- **R4** `npm run seed` asks the user to type `yes`, then replaces all data with the sample data.
- **R5** Each test run uses a database of its own and never touches the user's data.
- **R6** Out of scope: sign-in, several users, dark mode, phone layout, AI, integrations, other currencies, extra reports, tags, custom fields, changing stages, import or export, and any language other than English.

### Tables (Organizations, Contacts, Deals)

- **R7** Every table has:
  - a search box that matches any text column as the user types, ignoring case and accents, so "Mexico" finds "México";
  - columns that sort when their heading is clicked, with a second click reversing the order;
  - an "Add" button;
  - Edit and Delete on each row;
  - 25 rows per page, with paging.
- **R8** Clicking a row's name opens the record's page.
- **R9** The Contacts table has a status filter: All, Lead, Qualified or Customer.
- **R10** In the Deals table and on pipeline cards, an open deal whose expected close date is before today shows a "Late" badge.
- **R11** A table with no rows shows an empty state with an Add button. A search with no results says so and offers to clear the search.

### Records and validation

- **R12** These fields are required. Everything else is optional.
  - Organization: name.
  - Contact: name.
  - Deal: name, organization, value and stage.
  - Activity: type, description, and a contact or a deal.
- **R13** An email, when given, must be a valid address.
- **R14** A value is a whole or decimal number of US dollars, 0 or more. A probability is a whole number from 0 to 100.
- **R15** A form shows its errors beside each field and keeps what the user typed.

### Record pages

- **R16** An organization's page shows its details, its contacts and its deals. The page also has Add contact and Add deal buttons, which create the record already linked to this organization.
- **R17** A contact's page shows:
  - their details, their organization (as a link) and their deals;
  - their timeline, with a "Show deal activity" switch, on by default;
  - a "Log activity" button.
- **R18** A deal's page shows:
  - its details, its organization and its main contact;
  - its stage, probability and close date;
  - its timeline and a "Log activity" button.
- **R19** Timelines are newest first. They show notes, calls, emails, stage changes and status changes, each with its date and time.

### Activities and follow-ups

- **R20** An activity is a note, a call or an email. It has:
  - a description;
  - when it happened (now by default);
  - an optional follow-up date;
  - a "Done" flag for the follow-up.

  Activities can be edited and deleted.
- **R21** When an activity is logged on a deal with a main contact, an "Also show on the contact's timeline" box appears, ticked by default.
- **R22** A follow-up that isn't done is "Overdue" if its date is before today, and "Upcoming" otherwise.

### Stages, pipeline and automatic changes

- **R23** Each stage has a default probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% and Lost 0%.
  - Any change of stage sets the deal's probability to the new stage's default.
  - On an open deal, a probability set by hand is kept until the stage changes.
  - Won and Lost deals always have 100% and 0%.
- **R24** Every change of stage, whether by drag, edit or reopening, adds a stage-change entry ("Moved from Proposal to Negotiation") to the deal's timeline and to the dashboard's recent activity.
- **R25** Moving a deal to Won or Lost sets its close date to today. The date can still be edited.
- **R26** Moving a deal to Won makes its main contact a customer if they aren't one already. That adds a status-change entry to the contact's timeline: "Became a customer: [deal] won".
- **R27** Moving a Won or Lost deal back to an open stage keeps its close date, and the contact stays a customer.
- **R28** The pipeline has six columns in stage order. Each column header shows:
  - the column's deal count;
  - its total value;
  - its expected revenue (each deal's value times its probability).

  Above the board, the board shows the same total value and expected revenue for open deals only. Every figure updates as soon as a card moves.
- **R29** Cards can be dragged:
  - to another column, which changes the stage;
  - within a column, which changes the order.

  A card stays where it was dropped after a refresh. Dragging works with the mouse and with the keyboard (Space to pick up, the arrow keys to move, Space to drop, Escape to cancel).
- **R30** Each column has an "Add deal" button. It opens the deal form with that stage set, and the new card goes to the top of the column.
- **R31** If a deal's stage changes through its edit form, the deal goes to the top of its new column.
- **R32** If saving a drag fails, the card goes back to where it was and an error message says why.
- **R43** The board has a search box that shows only the cards whose deal name, organization or main contact match, ignoring case and accents. The column and board totals still count every deal.

### Deleting

- **R33** Delete always opens a dialog that names the record.
  - With no linked records, the dialog offers Delete and Cancel.
  - With linked records, it lists them by kind and name and offers four choices:
    - **Delete everything**;
    - **Delete only this record**, which keeps the linked records but unlinks them;
    - **Choose which to delete**, a checklist with every linked record unticked;
    - **Cancel**.

  The dialog does exactly what was chosen, in a single database transaction.
- **R34** The linked records are:

  | Record | Linked records | What "keep" does |
  |---|---|---|
  | Organization | its contacts, its deals | sets their organization to none (see Concern 1) |
  | Contact | deals where they're the main contact, activities on their timeline | sets the deals' main contact to none; activities follow Concern 2 |
  | Deal | its activities | activities follow Concern 2 |

  "Delete everything" on an organization also deletes the activities of the contacts and deals it deletes.
- **R35** After a delete, the user goes back to the table, and a message says what was deleted, such as "Deleted Acme and 4 linked records".

### Dashboard

- **R36** The dashboard has a range picker: Last 3 months, Last 6 months, Last 12 months, or This year. The default is Last 6 months, and the choice is remembered.
  - "Last N months" means the N calendar months ending with this month.
  - "This year" runs from January to this month.
- **R37** These figures follow the range:
  - revenue won and deals won (by close date);
  - win rate (Won ÷ (Won + Lost) for deals closed in the range);
  - a line chart of revenue won by month;
  - a bar chart of deals won and lost by month;
  - the funnel (Concern 6).
- **R38** These figures are current and ignore the range:
  - open pipeline value and expected revenue;
  - the pipeline visual;
  - recent activity (the last 10 timeline entries of any kind);
  - follow-ups (every one not yet done, overdue first, then by date). The follow-ups list shows the first 8 with "Show all", and each has a "Done" checkbox.
- **R39** Every dashboard figure matches the data. When the user returns to the dashboard after marking a deal won or adding a follow-up, the dashboard shows the change.

### Formats

- **R40** The app is in English. Dates and numbers are formatted by the browser's `Intl` with `en-US`, in one shared module. Checked with Node 26:

  | | Example |
  |---|---|
  | Date | Dec 2, 2026 |
  | Date and time | Dec 2, 2026, 3:30 PM |
  | Money | $1,234,567.50 |
  | Short money (charts and tiles) | $1.2M |
  | Percent | 25% |

  Every amount is in US dollars. Amounts in tables and on cards show whole dollars, and record pages show cents.
- **R41** Stage-change and status-change entries are stored as data (from, to), not as sentences, and the frontend writes the sentence. This keeps the door open for Spanish later.

### Speed

- **R42** With 5,000 contacts, 5,000 deals and 20,000 activities:
  - each table opens, searches and sorts in under 1 second;
  - the dashboard loads in under 1 second;
  - a drag on the board saves without visible lag.

## 3. Data model

SQLite, through SQLAlchemy Core tables, with Alembic migrations. Ids are integers. Times are stored in UTC, and dates without a time are stored as ISO dates. Money is stored as whole cents in an integer, so totals have no rounding error.

**organizations:** `id`, `name` (required), `website`, `industry` (free text), `notes`, `created_at`, `updated_at`.

**contacts:** `id`, `name` (required), `email`, `phone`, `job_title`, `organization_id` (may be null), `status` (`lead`, `qualified` or `customer`; default `lead`), `created_at`, `updated_at`.

**deals:**
- `id`, `name` (required);
- `organization_id` (null only after Concern 1);
- `main_contact_id` (may be null);
- `stage` (`new`, `qualified`, `proposal`, `negotiation`, `won` or `lost`);
- `value_cents`;
- `probability` (0–100);
- `close_date` (the expected date while open, the actual date once closed);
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

**settings:** `key`, `value`. For now this holds `dashboard_range`.

Organizations, contacts and deals also keep a `name_key`, the folded name (lower case, no accents), so names sort as people expect: "Álvaro", "beta", "Zulu" (plan Risk 7).

Rules:

- **Deal activities on the contact's timeline.** An activity logged on a deal with "Also show on the contact's timeline" ticked stores both `deal_id` and the deal's main contact at that moment as `contact_id`.
  - A contact's timeline shows every activity whose `contact_id` is that contact.
  - "Show deal activity" off hides the entries that also have a `deal_id`.
  - If the deal's main contact changes later, past activities stay with the person they happened with.
- **Card order.** Dropping a card between two others gives it a `position` halfway between theirs. When the gap gets too small, the column is renumbered within the same transaction.
- **Searching without accents.** Each searchable table keeps a lower-case, accent-free copy of its text in a `search_text` column, so searching needs no raw SQL.

## 4. API

The API is JSON under `/api`. During development the Vite server forwards `/api` to FastAPI. Errors come back as `{"error": {"code", "message", "fields"}}`, and the frontend shows the message beside the field it names.

| Method and path | Purpose |
|---|---|
| `GET/POST /api/organizations`, `GET/PATCH /api/organizations/{id}` | list (with `q`, `sort`, `order`, `page`), create, read with its contacts and deals, update |
| `GET/POST /api/contacts`, `GET/PATCH /api/contacts/{id}` | list (also `status`), create, read with organization, deals and timeline (`deal_activity=true\|false`), update |
| `GET/POST /api/deals`, `GET/PATCH /api/deals/{id}` | list, create, read with timeline, update (stage changes go through the same rules as a move) |
| `POST /api/deals/{id}/move` | `{stage, before_id, after_id}`: changes stage and place in one transaction, adding the timeline entries and the contact change |
| `GET /api/pipeline` | all open deals, plus Won and Lost from the last 90 days, by column, with totals |
| `POST /api/activities`, `PATCH/DELETE /api/activities/{id}` | log, edit and delete notes, calls and emails |
| `GET /api/{kind}/{id}/links` | what a delete would affect, for the dialog |
| `POST /api/{kind}/{id}/delete` | `{mode: "all" \| "only" \| "some", delete_ids}`: carries out the choice |
| `GET /api/dashboard?range=3m\|6m\|12m\|ytd` | every dashboard figure in one call |
| `GET/PUT /api/settings` | dashboard range |
| `GET /api/stages` | each stage's key, name, default probability and whether it's closed (Risk 2) |

Added during the build:
- `GET /api/deals` also takes `stage`, and `GET /api/contacts` also takes `organization_id` (for the deal form's main-contact list).
- `POST /api/{kind}/{id}/delete` also takes `dry_run: true`, which returns what the choice would delete without doing it, so the dialog never works out a delete's effect itself.
- `POST /api/test/reset` puts the sample data back. It exists only when `ACCOUNTABLE_TEST=1`.
- The API answers only requests made to `127.0.0.1` or `localhost`, on any port. Any other name in the `Host` header gets a 400 with the code `invalid_host` and no data, so a page on another site can't reach the data by pointing its own domain at this computer (DNS rebinding). Vite's dev server refuses other names too.
- Lists answer `{items, total, page, page_size}`.

The rules about stages, deletes and timelines live in the backend, in one module per area, so the API and any future client share them. The frontend never works out a stage's probability or a delete's effect by itself.

## 5. Design

### Brand

The look follows the brand skill. When anything below disagrees with the brand skill, the brand skill wins.

**Fonts**, bundled with `@fontsource` so the app works offline:
- Instrument Sans for headings and body text.
- Instrument Serif for the one accent line on the dashboard, a short greeting such as "Good morning".
- JetBrains Mono for amounts, percentages, counts and dates in tables, on cards and in the dashboard figures, with tabular figures so columns line up.

**Design tokens**, as CSS custom properties, so dark mode can come later by swapping values:

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--page` | `#F0F4F5` | page background | |
| `--panel` | `#FFFFFF` | panels, cards, dialogs (rounded 12px, no outline, a soft shadow) | |
| `--ink` | `#073B4C` Midnight | text | 12.08:1 on white |
| `--ink-muted` | `#4F6F7A` | secondary text | 5.40:1 on white, 4.88:1 on page |
| `--sea-green` | `#06D6A0` | primary buttons (Midnight text, 6.40:1), chart series 1 | |
| `--sea-green-text` | `#04785A` | Sea Green as text or small icons | 5.47:1 on white |
| `--marigold` | `#FFC145` | chart series 2, highlights (Midnight text, 7.46:1) | |
| `--marigold-text` | `#8F6100` | Marigold as text | 5.42:1 on white |
| `--coral` | `#F78C6B` | chart series 3 (Midnight text, 5.13:1) | |
| `--coral-text` | `#B5492A` | Coral as text | 5.31:1 on white |
| `--cerulean` | `#118AB2` | information, links in large text, chart series 4 | |
| `--cerulean-deep` | `#0C7191` | links and info badges with white text | 5.55:1 with white |
| `--raspberry` | `#EF476F` | Lost, alerts, chart series 5 | |
| `--raspberry-deep` | `#C93357` | "Late" and "Overdue" badges, delete buttons, errors (white text) | 5.13:1 with white |

The ratios were worked out with the WCAG formula (Concern 4).

**Rules:**
- No border on one edge of a panel, and no single line across the top of the page.
- Gradients only in chart area fills, and lightly there.
- Stage colors are as in Concern 3. Each stage always appears as a color dot plus its name, never color alone.

**Tone:** plain words and short labels, such as "Add deal", "Log activity", "Mark done", "Delete everything". No exclamation marks. Money always appears with its currency.

### Layout

- The page fills a laptop or desktop screen, at least 1280px wide. Content is up to 1440px wide and centered.
- **Top bar:**
  - The Accountable wordmark on the left.
  - The five sections in the middle. The current one is a filled Midnight pill with white text, with no underline.
- Each page has its title on the left and its main action (an Add button) on the right, with panels below.

### Screens

- **Dashboard.**
  - **Row 1, a white hero panel.** On the left:
    - the greeting in Instrument Serif, in Sea Green Text, and today's date;
    - Revenue won for the range as a large mono figure, with its change from the previous period of the same length;
    - four small figure boxes on the page color: Deals won and Win rate (each with its change), Open pipeline (with its deal count) and Expected revenue.

    On the right, the revenue line chart, with the range picker above it. The range picker is a segmented control, with the chosen range in Sea Green. December, still in progress, is drawn dashed.
  - **Row 2, three panels:**
    - Open pipeline: one stacked bar of the open stages in stage colors, with 2px gaps between them, then a list of each stage's value, deal count and probability, then the total open value and the expected revenue.
    - Sales funnel: one bar per stage, centered and narrowing, each showing the stage name and value, with "74% carried on" between them. Won is Midnight with white text.
    - Deals won and lost: grouped bars by month, Sea Green and Raspberry, with a legend and the won count above each bar.
  - **Row 3, two panels:**
    - Follow-ups, in two groups, Overdue and Coming up. Each follow-up has a checkbox, its text, the record it belongs to and a badge: Raspberry Deep "Overdue Nov 27" or a soft Cerulean "Due Dec 3".
    - Recent activity: each entry has an icon, or a stage-color dot for stage changes, then its text and when it happened. System entries are in muted text.
  - Every chart has a legend or direct labels, labels on its axes and a tooltip that gives the exact value.
- **Tables.**
  - The search box and any filters sit above the table.
  - The table sits in a white panel, with header labels in muted text and amounts right-aligned in mono.
  - Edit and Delete appear as icon buttons with labels for screen readers.
  - Status and stage appear as soft-colored pills with text.
- **Record pages.** Two columns:
  - On the left, a panel with the details and an Edit button, then the linked-records panels.
  - On the right, the timeline panel, with "Log activity" at its top.
  - In the timeline, each entry has an icon for its kind, the text, the time, and Edit and Delete for notes, calls and emails. System entries are quieter: muted text and a small stage-color dot.
- **Pipeline.**
  - **Header row:** the page title, then three small white boxes for Open deals, Total value and Expected revenue. On the right are the search box and the Add deal button.
  - **Columns:** six soft grey columns (`#E5ECEE`, with Won and Lost a little lighter). They scroll sideways if the screen is too narrow.
  - **Column header:** a stage-color dot, the stage name, and the count in a small white pill. Below that, the Value and Expected figures sit side by side, each with its label above it. Won and Lost show Value only, with "Closed in the last 90 days".
  - **Cards** are white, with 14px padding and 10px between cards. Each card shows:
    - the deal name and the organization;
    - the value in mono, with the close date on the same line, or a "Late" badge;
    - a thin probability bar in the stage's color, with "50% likely" and the main contact below it. A late card shows "Was due Nov 20" instead of the contact.

    A late card also has a 2px Raspberry Deep outline. Won and Lost cards leave out the probability bar.
  - **Column foot:** "+ Add deal" at the foot of each open column, and "View all in Deals" under Won and Lost.
  - **Dragging:** a dragged card lifts straight up with a shadow, without tilting. The other cards slide aside to show where it will land. Nothing on the board is ever an empty box: no gap is left once the drag ends, and none is shown when nothing is being dragged.
- **Dialogs.** Forms and the delete dialog are centered modal dialogs.
  - They keep focus inside, Escape closes them, and focus returns to the button that opened them.
  - The delete dialog lists linked records grouped by kind, with counts. It shows its three choices as large option cards, and the checklist appears under "Choose which to delete". The confirm button is Raspberry Deep and names the action, such as "Delete 3 records".
- **Messages.** Short toasts at the bottom right confirm saves and deletes and explain errors.

### Accessibility

- WCAG 2.1 AA for text contrast, as the token table shows.
- Every control works from the keyboard, focus is always visible, and every icon button has a label.
- Charts have a summary for screen readers, and the figures they show are also on the screen as text.

### Chosen mockup

**D, Combined** (`docs/mockups/d-combined/`), chosen by the owner on 2026-12-02. The screens above describe it.

- **Why:** the owner liked the structure and charts of B (Midnight) together with the look and colors of A (Ledger).
  - From B it takes the hero panel with the main figures beside the revenue chart, the stacked pipeline bar, the stepped funnel, the grouped follow-ups, and the cards with a probability bar.
  - From A it takes the light page, the white panels, the pill menu and the soft grey columns.
- **Changes the owner asked for:**
  - The dragged card no longer tilts.
  - The column headers and cards have more room.
  - The empty "drop here" box was removed, because on a still board it looked like an error.
- **Not chosen:** mockups A, B and C stay in `docs/mockups/` for reference.

## 6. Libraries

The libraries are popular and well maintained. None of them is hand-rolled.

**Frontend:**
- React Router for pages.
- TanStack Query for data and caching.
- TanStack Table for the tables.
- dnd-kit for the pipeline, including keyboard dragging.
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

One sample data file, in English. Every company and person is made up, with no real brands.

- **About 15 organizations**, across software, manufacturing, retail, healthcare, logistics, education, hospitality and professional services.
- **About 45 contacts**: about half leads, a quarter qualified and a quarter customers. A few have no organization.
- **About 50 deals**, with values from $2,000 to $250,000:
  - every stage represented;
  - won and lost deals spread over the past 12 months, so every range shows data;
  - open deals expected to close over the next 4 months;
  - 3 or 4 late deals;
  - a full stage history for every deal.
- **About 150 activities**: 5 overdue follow-ups, 6 due in the next two weeks, some done, and a few deal activities kept off the contact's timeline.

Dates are stored relative to the day of seeding, as offsets in days. That way the data looks current whenever the reset is run, and the late deals and overdue follow-ups stay late and overdue.

## 8. Testing

- **Backend unit tests (pytest):**
  - every rule in R23 to R27 and R33 to R35;
  - card ordering;
  - dashboard figures for each range, against hand-made data with known answers;
  - validation;
  - that the seed loads every kind of record and keeps late deals late.
- **Frontend unit tests (Vitest):**
  - formatting of dates, money and percentages;
  - forms and their errors;
  - the delete dialog's three choices;
  - the range picker.
- **End-to-end (Playwright),** one for each success criterion in the intent, on a fresh copy of the sample data:
  - add, search, sort, edit and delete in each table, including all three delete choices;
  - drag between and within columns, then refresh;
  - Won updates the contact and the dashboard;
  - deal activity appears on the contact, and the switch hides it;
  - no console errors on any page.
- **Speed:** a backend test loads the R42 volumes and checks the list and dashboard endpoints stay within time.

## 9. Success criteria and where they're met

| Intent criterion | Requirements |
|---|---|
| 1. Starts with one command, lands on the dashboard with sample data | R1, R2, R36–R38 |
| 2. Add, search, sort, edit, delete; it lasts; delete choices; reset | R3, R4, R7–R15, R33–R35 |
| 3. Status filter, linked records on each page | R9, R16–R18 |
| 4. Pipeline drag, probabilities, Won and Lost effects, order kept, totals, late deals | R10, R23–R32, R43 |
| 5. Timelines, deal activity on the contact, follow-ups on the dashboard | R17–R22, R24, R38 |
| 6. Dashboard figures match each range | R36–R40 |
| 7. Sharp, on-brand, stunning dashboard | Section 5 and the chosen mockup |
| 8. Used end to end in a real browser, no console errors | Section 8, plus a person using the app |

## 10. Decisions taken in the build, confirmed by the owner

`docs/plan.md` proposed these to fill gaps in this spec (its Risks 1 to 6). The build follows them, and the owner confirmed all six on 2026-12-03.

1. **The funnel and deals that skipped a stage.** A deal counts at every open stage up to the furthest it reached. A won deal counts at every open stage and at Won. A lost deal counts up to the stage it was lost from. So the funnel always narrows.
2. **Probability in the edit form.** Changing the stage in the form fills in that stage's default, which the user can still change. If a request changes the stage and sends a probability different from the deal's old one, the typed probability is kept; otherwise the default applies. Won and Lost are locked at 100% and 0%. The same rule applies to a close date typed in the same edit as a move to Won or Lost.
3. **A deal created at Won or Lost** is treated like a move: no close date given means today, Won makes the main contact a customer, and the timeline gets one "Created in Won" entry, stored as data like a stage change.
4. **"View all in Deals"** opens the Deals table with a stage filter set to that stage.
5. **The one command:** the first time, `npm install`; after that, `npm run dev`. `uv run` installs the Python packages by itself on first use.
6. **Clicking a card** opens the deal. A drag starts only after the pointer moves 6px. With the keyboard, Space picks a card up and Enter opens it.

Also decided in the build, within the spec's intent:
- Changing a contact's status in their edit form adds a status-change entry ("Status changed from Lead to Qualified"), since R19 lists status changes on the timeline.
- A Won or Lost deal's close date can be changed but not removed, since the board and every dashboard figure place a closed deal by it (R25, R39). A deal moving to Won or Lost with the date left blank still gets today. *Added after the review of 2026-12-03.*
- While a card is dragged, the board's totals use the new stage's default probability from `GET /api/stages` until the server answers, so they can change at once (R28).
- A contact's page also has an "Add deal" button, like an organization's (R16). It opens the deal form with that contact as main contact and their organization chosen. For a contact with no organization, the form asks for one and keeps the contact.

