# Testing

Part of the [Accountable spec](../spec.md). What the backend, frontend and end-to-end tests cover.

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
