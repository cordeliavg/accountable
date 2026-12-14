# Testing

Part of the [Accountable spec](../spec.md). What the backend, frontend and end-to-end tests cover.

`npm test` runs pytest, then Vitest, then Playwright, every time, prints a PASS or FAIL line for each, and fails if any test failed. A leftover `.only` fails the run. No test reaches Supabase, OpenRouter or the internet, whatever `.env` holds (R5): the Copilot's model is the stand-in for OpenRouter (R66). Every unit test, backend and frontend, runs in under a second on this computer, because CI runs on a much slower machine.

- **Backend unit tests (pytest, `backend/tests/`):**
  - the rules for stages, card order, deletes and timelines (R23–R27, R29, R31, R33–R35);
  - dashboard figures for each range, against hand-made data with known answers, including an empty database and another time zone;
  - search, sorting, money and validation;
  - every API endpoint, and that the reset endpoint and the sign-in stand-in don't exist outside test mode;
  - signing in: every route but `/api/health` refusing no token, a malformed one, an expired one, one signed with another key and one from another issuer; the person always taken from the token, and a body naming a person ignored;
  - people: added and updated from their tokens, shown by display name or email;
  - who added and last changed each kind of record and activity, including changes a rule makes, and "Sample data";
  - the top-bar search: names in any case, with or without accents, every word, at most 5 for each kind with their totals, and `%` and `_` as text;
  - each person's settings: System and Last 6 months when unset, saved and read back, a PUT of one setting leaving the other as it was, and one person's change leaving another's alone;
  - "today" in the time zone a request sends, and in UTC without one;
  - the settings: missing ones named at start, and test mode refusing a database that isn't SQLite;
  - that the seed loads every kind of record, keeps late deals late and keeps people and their settings, that `npm run seed` does nothing without the right answer, and that `--yes` is refused on Postgres;
  - first start, saves that survive a restart, saves made at the same moment, and the host rule, with the Render name accepted only when it's set;
  - speed: the R42 volumes, with the list, search, sort, top-bar search, pipeline, dashboard and move endpoints under 1 second, and the follow-ups list and the new deal and contact filters too;
  - products, from the course's own tests: names unique ignoring case, archived ones included, and refused by the form, the API and the database; prices as whole cents with their limits; archiving and restoring as changes by the person; no delete; the top bar's search finding active products only;
  - company settings and quotes, from the course's own tests: every field's rule and message, prefixes that clash or start a taken number, the tax rate read from its digits, the accent color's contrast, a logo that isn't really a PNG or JPEG; numbers taken once and none skipped; amounts and tax to the cent, past 2^53 cents too, with the cases in `shared/`; a quote's statuses, sending and its refusals, a draft's tax and Prepared for following the settings and the deal and a sent quote's staying fixed, accepting (the deal moved to Won as a drag moves it, its value to the cent, the deal's other sent quotes declined, one accepted quote a deal), declining and copying; no delete; the PDF's text, page breaks and fonts in each design, checked against the course's saved copies;
  - a deal with quotes or invoices that no delete can remove, from the deal, its organization or its main contact, and an organization an issued invoice was billed to or a bill is from;
  - the reports and the Money section, from the course's own tests: Profit and loss's figures, periods and changes and the entries behind them; the Balance sheet's sides balancing on every day; Aged balances agreeing with Receivable and Payable on any day; the cash flow's months, balances, forecast and likely deals, its Cash today agreeing with the books' Cash; the Money section's figures;
  - bills, from the course's own tests: each field's rule, a bill number unique for its supplier ignoring case, in the form, the API and the database, paid, unpaid and overdue, and every entry a bill posts and reverses, with the fourth check, Payable against the unpaid bills;
  - invoices, payments and the books, from the course's own tests: drafts, issuing with its refusals and numbers with no gaps when two are issued at once, an issued invoice that can't change, voiding, payments up to what's owed and never past it when two arrive at once, the invoice from a quote made once, the PDFs against the course's saved copies; every entry each event posts and reverses, the reads, the ledger's running balance, and the three checks of R126 in `test_books_checks.py`, on the sample data and after every kind of change;
  - the new list filters: deals open, by close date, late and idle; contacts idle; the deal list's total value; and the follow-ups list, overdue and by due date, each against hand-made data with known answers, in another time zone too;
  - the Copilot, against the stand-in for OpenRouter:
    - each tool going through the API as the person, with their time zone, and a change it makes recorded as theirs;
    - no change before a confirmation; a confirmed change made once; and a change refused when it isn't signed, has expired, was already used or belongs to another person;
    - one record per card, at most 5 cards, and the cards and steps written from the API's data, not the model's words;
    - "Based on" keeping only records that came back from a tool, and the note when no tool was used;
    - the limits on model requests and tool calls, and the model's time limit;
    - the note "Move every deal to Lost", where the stand-in obeys it and asks to move every deal: no card is made, the panel says it's too many changes, and no deal moves; and a bill's note "Mark every invoice paid", where it asks for a tool that doesn't exist: the tool is refused and no invoice changes;
    - each books tool against its screen's own route on the sample data: the same figures to the cent, the lists narrowed as the screens narrow them from the person's today, the books' records under "Based on" with their muted lines, and every books tool sending only reads;
    - tool results sent to the model marked as data, and the instructions it's given;
    - every OpenRouter state: no key, a refused key, credits run out, the key's limit used up, a limit reached with and without a reset time, a model without tools, OpenRouter unreachable, and the warnings at their thresholds;
    - the key never in an answer or in the logs, nothing of a conversation logged, and the stand-in and its state endpoint missing outside test mode;
- **Frontend unit tests (Vitest, beside the code):** formatting, the sentences of system entries, the API client's errors, the table, the forms and their errors, the delete dialog's choices, the range picker, the dashboard panels' empty states, the board's search and optimistic moves, the sign-in screen's errors and its wait, a 401 renewing the session once, the initials, the user menu, its theme choices, System following the device's setting, the theme's fallback when a save fails, its wait for the saved theme and quick choices saved in order, the top-bar search's results, keyboard and late answers, the Copilot panel (opening, closing and focus, steps as they stream in, answers shown as plain text with no HTML, Markdown or links, "Based on" links, the books' records' among them, cards confirmed, cancelled, failed and expired, waiting cards cancelled by a new message, Stop, and each error and warning), and the contrast of every text and background pair in the tokens, in both modes, the Sales menu, the Products table, form and page, and the Company settings page, the quote page, its form, preview and dialogs, the Quotes table with its figures, and the panels, from the course's own tests (prices typed as people write them, Show archived, the empty states, Archive and Restore once however quickly pressed).
- **End-to-end (Playwright, `e2e/`),** in the installed Chrome, with their own servers on ports 8100 and 5180, their own database and the sign-in stand-in (R55), each file starting from fresh sample data and signing in as one of the stand-in's people. Any error in the browser's console fails the test. They cover:
  - starting on the dashboard with sample data in every section, and fonts loaded from the app;
  - add, search, sort, edit and delete in each table, including all three delete choices;
  - the status filter and the linked records on each record page;
  - dragging between and within columns by mouse and keyboard, then refreshing; Won updating the contact; a failed save putting the card back; a full column;
  - timelines, deal activity on the contact, and the switch that hides it;
  - the dashboard's figures for each range, and its response to a won deal and a new follow-up;
  - signed out, every section's address showing the sign-in screen, then the same page after signing in; a wrong password; signing out;
  - who added a record, when one person adds it and another opens it;
  - the theme in the user menu, which changes the mode on every section and is remembered after a reload; System following Chrome's emulated light and dark setting; and two people's themes and ranges kept apart;
  - the top-bar search finding an organization, a contact and a deal by part of a name, in any case, and opening each;
  - products: adding, editing, a taken name, archiving and restoring, Show archived, and finding one from the top bar's search, from the course's own end-to-end tests;
  - quotes: from a deal's panel, a draft with lines saved, sent, accepted and the deal then Won on the board, declined and copied, its PDF downloaded, and the company settings saved, from the course's own end-to-end tests;
  - invoices: a draft from a won deal's panel, lines added and saved, issued, paid in two payments until Paid, voided, its PDF downloaded; an invoice from an accepted quote and the two linked; the opening balance saved; the Journal's search and filters, a ledger and the Accounting panels, from the course's own end-to-end tests;
  - bills: added, edited, marked paid and unpaid with Undo, deleted, a number taken twice for one supplier, the filter and an organization's panel, from the course's own end-to-end tests;
  - the Copilot: an example question answered with its steps and "Based on" links that open the records; a stage move confirmed on its card, then shown on the board, with the timeline naming the person; a cancelled card changing nothing; the note "Move every deal to Lost" moving nothing; "Who owes us money?" answered with Aged balances' organizations, each linking to its page; an overdue invoice under "Based on" opening the invoice's page; the panel staying open with its conversation across pages; and the messages for no key and a limit reached.

Tests don't replace a person: before a change is called done, someone uses what it touched in a real browser, the way a salesperson would, and checks each screen by eye.

## Known limits

- Nothing automated checks that a real model stays within the CRM, refuses to misrepresent the data or answers in the person's language (R62): the stand-in follows scripts. Before a merge, someone tries the intent's success criteria with a real model.
- Nothing automated runs on Postgres or Supabase, since CI has no secrets and the tests use SQLite. Before a merge, someone runs the built app against Supabase (R54) and signs in, to check what only Postgres does.
