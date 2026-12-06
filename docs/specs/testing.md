# Testing

Part of the [Accountable spec](../spec.md). What the backend, frontend and end-to-end tests cover.

`npm test` runs pytest, then Vitest, then Playwright, every time, prints a PASS or FAIL line for each, and fails if any test failed. A leftover `.only` fails the run. No test reaches Supabase or the internet, whatever `.env` holds (R5). Every unit test, backend and frontend, runs in under a second on this computer, because CI runs on a much slower machine.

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
  - speed: the R42 volumes, with the list, search, sort, top-bar search, pipeline, dashboard and move endpoints under 1 second.
- **Frontend unit tests (Vitest, beside the code):** formatting, the sentences of system entries, the API client's errors, the table, the forms and their errors, the delete dialog's choices, the range picker, the dashboard panels' empty states, the board's search and optimistic moves, the sign-in screen's errors and its wait, a 401 renewing the session once, the initials, the user menu, its theme choices, System following the device's setting, the theme's fallback when a save fails, its wait for the saved theme and quick choices saved in order, the top-bar search's results, keyboard and late answers, and the contrast of every text and background pair in the tokens, in both modes.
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
  - the top-bar search finding an organization, a contact and a deal by part of a name, in any case, and opening each.

Tests don't replace a person: before a change is called done, someone uses what it touched in a real browser, the way a salesperson would, and checks each screen by eye.

## Known limits

- Nothing automated runs on Postgres or Supabase, since CI has no secrets and the tests use SQLite. Before a merge, someone runs the built app against Supabase (R54) and signs in, to check what only Postgres does.
