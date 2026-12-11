# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: read this first. It sums up the whole product as it stands today and holds the index of the area files.
- `docs/specs/`: the detail of the spec, one file per product area, such as `docs/specs/pipeline.md`. After spec.md, read only the area files the current change touches; spec.md's index says which file holds each requirement (R1, R2…) and where the old section numbers cited in code comments went. Together, spec.md and the area files are the authority on what Accountable does.
- `docs/changes/<branch name>/`: each change has a folder named after its git branch, with its `intent.md` (what the change is for) and `plan.md` (how it gets built). Read only the current change's folder, the one for `git branch --show-current`. The other folders are past changes: don't read them, since the spec already holds what they decided. If the current branch has no folder, there's no change folder to read.
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far, and how to install, run, reset and test
- `docs/REVIEW.md`: the review policy
- `docs/STANDARDS.md`: the coding standards. Follow them in every change.
- `docs/IMPROVE.md`: how to improve the harness. Follow it at Deploy, after the review fixes and before the merge.

A change that alters what the product does updates, in the same branch, every area file in `docs/specs/` it affects, and `docs/spec.md` too when the overview or the index changes: a new or removed requirement, a new area file, or something the overview says that's no longer true. That way the spec describes the product with the change once it merges. The spec is written before the code and drifts while it's built, so before calling a build finished, read back every part of the area files and spec.md that the change wrote or touched and check it against the code. A figure, a name or a mapping the spec takes from anywhere else (a calculation, another branch's spec, an outside document) is worked out or read from its source before it's written, never from memory.

Update `docs/STATUS.md` when you finish a piece of work

## Running

- The settings live in `.env` (`DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`; see `.env.example`). `protect-env.mjs` keeps agents from editing it, and it must never be read out or committed.
- `npm run dev` works on the team's real data in Supabase, as Render does. To try something out, use `npm run dev:offline` (http://localhost:5190, its own SQLite database with fresh sample data, and made-up people it prints when it starts). Don't run `npm run seed` or `npm start` against Supabase without the owner's say-so: both change the team's data.

## Checks

- `npm run check` runs every check and fails if any of them fails: Prettier and ESLint (recommended TypeScript, React Hooks and accessibility rules) for the frontend, ruff format and ruff check for the backend, a cyclomatic complexity of at most 15 per function (ESLint `complexity`, ruff `C901`), tsc and ty, gitleaks over the git history and the working tree (the git-ignored `.env` is allowed), then `npm test` with at least 80% unit test coverage in pytest and Vitest.
- Run `npm run check` before you say a piece of work is finished, and fix what it finds until it passes. Report the real output. Fix the code, not the rules: don't relax a rule, add an ignore comment or exclude a file to make a check pass. If a rule doesn't suit this project, ask the owner first.
- `npm run check:quick` runs the same without the end-to-end tests, for quick turns while working.
- Only one `npm test` or `npm run check` runs at a time, since two would overwrite each other's coverage and ports: one started while another is going waits for it (up to 8 minutes), then starts. `npm run format` fixes the formatting (Prettier and ruff format).
- CI (`.github/workflows/ci.yml`, on every push to any branch) runs gitleaks, then `npm run check:quick`. It leaves out the end-to-end tests, so a green CI run says nothing about them: `npm run check` on this computer is their only run, and it must pass before each merge.
- gitleaks is a separate program, not an npm package: install it once (`brew install gitleaks` on a Mac).

## Hooks

- **Git pre-commit (lefthook, `lefthook.yml`):** formats the staged files with Prettier and ruff format and stages the result, then runs ESLint and ruff check on the staged files, tsc and ty, and gitleaks on the staged changes. No tests, so it stays quick. `npm install` installs it (the `prepare` script). Fix what it finds rather than skipping it with `--no-verify`.
- **Claude Code (`.claude/settings.json`, scripts in `.claude/hooks/`):** when Claude finishes a turn, `check-on-stop.mjs` runs `npm run check:quick` and sends any failure back to fix. It blocks the stop once, then lets Claude stop, so it can't loop. `protect-env.mjs` blocks any edit to a `.env` file. `reviewer-read-only.mjs` runs only for the reviewer subagent, from its own file, and lets its Bash run only commands that read. `ui-check-report-only.mjs` runs only for ui-check, from its own file, and lets its Write save only `.playwright-mcp/ui-check-report.md`.

## Subagents

Project subagents live in `.claude/agents/`. Claude Code loads them when a session starts, so restart it after adding or changing one.

- **reviewer** (Sonnet): reviews a branch, a commit or a range against `docs/REVIEW.md` and reports its findings by severity: Important, Minor, Nits. It has Read and Bash, and its hook allows only commands that read (git diff, log, show, grep and the like). It never changes anything. Use it at Deploy.
- **ui-check** (Sonnet): opens the running app offline (start `npm run dev:offline` first, never `npm run dev`) with the Playwright MCP server, signs in as one of the offline stand-in's made-up people, screenshots each page in light and dark mode, checks it against the brand skill and `docs/spec.md`, and reports what's broken, off-brand or off-spec. Its screenshots go only in `.playwright-mcp/`, which git ignores, and it saves its report there as `ui-check-report.md`, so a later session can read the last one. It doesn't change code or data. The Playwright MCP server runs with `--isolated` (`.mcp.json`): each session starts a fresh browser profile, with no saved sign-ins or form history.

## Code copied from the course

- The course's pages pad themselves (`px-5`, `px-6`, `mx-5`, `mx-6` on their headers, wrappers, panels and alerts, and `pb-4`, `pb-6` under their last panel), and this app's `main` already does: take every horizontal padding or margin, and the bottom padding, off a copied page's own wrappers and panels (`grep -nE '\b([mp]x|pb|mb)-[0-9]'` over what was copied; padding inside a panel stays), and put the page's main button at the right with `ml-auto`. Then measure, in `npm run dev:offline`, that the title, the panels and the buttons line up with the top bar (x=32 to 1408 at 1440px). Products left it in the shared components, quotes in its pages, and invoices in the Journal, the ledger and New invoice; ui-check or the reviewer caught each. In reports the bottom padding made the Balance sheet scroll at 1440 by 900, against its spec.
- This app's Tailwind (`finance/tailwind.css`) has only the utilities and a theme of this app's tokens: no `theme.css` and no preflight. So a class the copied code uses can make no rule here, and an element it relies on preflight for keeps the browser's look. Before calling a copied screen done:
  - every theme value it reads must exist, and two tests say so: `styles/cssVariables.test.ts` fails on a variable that's read and never defined (shadows, colors), and `styles/tailwindTheme.test.ts` on a class that makes a rule with Tailwind's own theme and none with this app's (breakpoints such as `md:`, `font-normal`, `rounded`). Add the value to `finance/tailwind.css` or `styles/tokens.css`, with the course's or Tailwind's own, rather than changing the copied class. Quotes' `--shadow-popover` and invoices' `md:` made no rule, so the picker had no shadow and the ledger's panels stacked. The rule alone didn't stop it: `--shadow-popover` stayed undefined from invoices to reports, and `--shadow-tooltip` with it, until the test, and in reports `font-normal`, `rounded`, `rounded-md` and `animate-pulse` made no rule either, so Profit and loss's row names were the browser's bold.
  - check that every element it draws that preflight reset (tables, fieldsets, lists, paragraphs, headings) is covered by the `.finance` reset in `finance/components.css`, and add preflight's rule there if not. Quotes brought a fieldset, a list and paragraphs, and invoices tables whose Total rule didn't draw.
- The course's code doesn't always do what its own spec says, so a copied screen is checked against its spec's Screen section, sizes and weights included, and not only against the course's look: invoices' payment button never read "Hide accounting", and in reports Aged balances' totals row and Profit and loss's figures weren't as their spec drew them. ui-check caught both.
- A course spec converted to this app's numbers cites the course's codes (`Q3`, `H8`, `T4`…): map each one by reading its definition in the course's spec, not from its letter, and after converting, read every requirement each new citation points to. In reports a guessed map sent the course's Q2 (no console errors) and Q3 (keyboard and focus ring) to R42 (volumes), turned the quarter label `Q1 2026` into `R42 2026`, and H8 (empty states) to R37.
- Every table the sample data fills is in `CLEARED` (`seed/load.py`), in the order a delete needs, and every clearing reads that list: the seed, `seed/volume.py` and the test-only resets. A new table goes there, and nowhere else. `volume.py` (quotes) and the test-only products reset (invoices) each had a list of their own that missed the new tables.

## Testing

- `npm test` runs every test: pytest (backend), Vitest (frontend), then Playwright (end-to-end, in the installed Chrome). It runs all three even if one fails, prints a summary, and exits with 1 if any test failed.
- Run `npm test` before you say a piece of work is finished, and fix failures until it passes. Report the real output.
- It needs nothing else running: Playwright starts its own servers on ports 8100 and 5180 with their own SQLite database and the stand-in for Supabase Auth, so it works while `npm run dev` is open and never reaches Supabase.
- No test reaches Supabase or the internet, whatever `.env` holds: the tests set every setting themselves, and test mode (`ACCOUNTABLE_TEST=1`) refuses any database that isn't SQLite.
- One part at a time: `npm run test:backend`, `npm run test:frontend`, `npm run test:e2e`. `npm run typecheck` checks the TypeScript.
- One file at a time, with the project's own settings and nothing set by hand: `uv run pytest backend/tests/test_x.py` from the repo's root (the tests set every setting themselves; setting `ACCOUNTABLE_TEST` or a database yourself changes what they test), `npx vitest run src/x.test.tsx` from `frontend/`, and `npx playwright test -c e2e/playwright.config.ts x.spec.ts` (without `-c` it looks for a downloaded browser instead of the installed Chrome).
- Don't leave `.only` in a test: Vitest and Playwright are set to fail on it.
- Every optimistic save gets a Vitest test for each case in `docs/REVIEW.md`'s Bugs pass, including two overlapping saves where the first fails: the screen must keep the later value, never go back to an older one. Reviews caught a save that broke one of these in the MVP, dark mode and multi-user, so the build has to test it, not leave it to the review.
- Every button that writes (save, send, copy, delete) ignores a second press while the first is on its way, with a ref, as `FormDialog`, `Confirm` and the quote's Copy to new draft do: `disabled={isPending}` alone comes too late, since a second press can land before React redraws the button. Its Vitest test presses it twice inside one `act()` and expects one request. Two quick presses sent two writes in dark mode (settings) and in quotes (Copy to new draft, and Delete).
- Every dialog that opens from a page's own button, not a Radix `Dialog.Trigger`, gives focus back to that button when it closes, by Escape, Cancel or its own button, as `Dialog`, `FormDialog` and `Confirm` do; the course's dialogs don't, so each one copied from it needs this. A dialog that changes once its data arrives keeps one `<Dialog>` and changes what's inside, since a new one would take focus back to nothing. Each gets a Vitest test that checks `document.activeElement` after it closes. Copied dialogs lost the opener in products (`FormDialog`) and in quotes (`Confirm`, and the delete dialog's held deal); invoices and bills bring more (`MarkPaidDialog`, `EntriesDialog`, `MonthDialog`, `ConfirmDelete`).
- A test for one of the two rules above proves the rule only if it fails without it: take the ref guard, or the focus return, out for a moment, run the test, and see it fail, then put it back. Copied tests count too. In invoices five copied dialogs had no focus test, and in bills the course's double-press tests used `dblClick`, whose two clicks are a tick apart, so they passed with the guard taken out.
- Test what the app does, not a file's source text: run it, render it or call it. A test that reads source text can pass while the behavior is broken (`colorMode.test.ts` in dark mode; `test_the_dev_command_starts_the_api_on_this_computer_only` still reads `vite.config.ts`).
