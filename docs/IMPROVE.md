# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected, what the checks caught, ui-check's last report (`.playwright-mcp/ui-check-report.md`) and any test that failed only sometimes. Earlier changes' mistakes are in "Seen once" below, and in the review-fix sections of `docs/STATUS.md`. Before counting a finding, confirm it: a reviewer's "unverified" or a guessed cause is not yet a mistake. Look for older instances too: a mistake first noticed now may have been made in an earlier change.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. A flaky test counts as a tool: find its cause and fix the test. Then take it off "Seen once".
   - Put the correction where the mistake is made. The build reads AGENTS.md and the area files; only the reviewer reads REVIEW.md. A correction in REVIEW.md alone catches the mistake after it's made, so if one comes back after it was corrected there, add a build-time rule or a test as well.
3. Add each mistake seen for the first time to "Seen once", in a line: what happened, and the change it happened in. Give a cause only once it's proven, and say how.
4. Remove anything out of date.
5. Record in `docs/STATUS.md` what this round changed in the harness.
6. Improve this file, so that the next round makes a better change. Keep this as the last step.

A claim from the reviewer or ui-check is confirmed by running it before it's counted or fixed: a claim about layout by measuring it in the running app (a bounding box, a computed style, a scroll width), any other by a test that fails before the fix, or by running the code it names. In `products`, ui-check said the tables couldn't scroll sideways beside the Copilot, and `main` has `overflow-x: auto`. In `quotes`, the reviewer said Postgres's sums would come back as `Decimal`, and FastAPI's encoder turns a whole `Decimal` into a whole number in the JSON, while its findings on Copy to new draft, the held deal's dialog and `seed/volume.py` each had a test fail before the fix. In `invoices`, ui-check wrote off the ledger's stacked panels as a stale stylesheet because a reload showed them side by side: they were side by side because the fix had just landed. A fault that goes away mid-check is reported with when it went away, and checked against what changed meanwhile.

## Seen once

- A cause written down as a guess, and wrong: `dark-mode` said the keyboard drag test "checks the slide before it has started". In `multi-user`, logs showed that dnd-kit hadn't yet started listening for keys (`multi-user`).
- The Mac's TCP connections in TIME_WAIT stopped expiring after 194 days up, so local connections stalled and the end-to-end tests timed out at random. A restart cleared it: about 12,700 stuck connections on the test ports before, none after (`multi-user`).
- The end-to-end reset built the sample data on UTC's today while the pages used the browser's (`multi-user`).
- A stand-in token written to disk by the tests, first in a Playwright storage file, then in a failing test's call log in `test-results/`. gitleaks caught both (`multi-user`).
- A detail added to one kind of record and not the others: only the organization page showed "Added" (`multi-user`).
- A box sized for `type="text"` clipped its placeholder once it became `type="search"`, which keeps room for a clear button (`multi-user`).
- A line in `docs/STATUS.md` made untrue by the change: the idea for a calendar by responsible person still said user accounts "aren't in the product yet" (`multi-user`).
- One class name with two meanings: the course's `num` (mono figures) and this app's `td.num` (a right-aligned figure column). Brought in globally, it turned the CRM tables' figure headings mono. Before-and-after screenshots of every section caught it (`products`).
- A Tailwind `@theme` variable named after the token it reads (`--font-sans: var(--font-sans)`), which Tailwind writes on `:root`: a cycle that would have taken every screen's fonts away. Reading the built CSS caught it (`products`).
- A CSS rule with no effect: `.navmenu`'s width lost to `.usermenu`'s, same specificity, in a file loaded later. The reviewer flagged it; measuring the open menu confirmed it (`products`).
- A checkbox drawn by hand in Sea Green, about 1.7:1 on white when ticked, instead of the browser's own in Sea Green Text. ui-check caught it (`products`).
- A column type that held on SQLite and not on Postgres: `deals.value_cents` was an INTEGER, so on Postgres a deal over $21,474,836.47 couldn't be saved, before `quotes` too. Found by reading the column types when the cap rose to $1 trillion; `0004` makes it a BIGINT. Only the by-hand check on Supabase can show it (`quotes`).
- Load order that hung on ruff's import sort: books modules imported from inside `accountable.api` failed whenever one sorted before `fields`, and products had worked only because "products" sorts after "fields". `areas.py` now joins them after the package is whole (`quotes`).
- Copied code that needs a router feature only the tests had: the invoice draft's leave guard uses `useBlocker`, which needs a data router. Vitest renders it in `createMemoryRouter`, so every unit test passed, while the app's `BrowserRouter` threw on every draft page. The end-to-end tests caught it (`invoices`).
- A copied test that stubbed a global and never gave it back: the invoice page's PDF test replaced `URL`, so a later test's navigation failed now and then. The stack trace named the stub; the file now unstubs after each test (`invoices`).
- A change to the sample data that broke older end-to-end tests' choice of records: with an issued invoice billed to nearly every sample organization, `delete.spec.ts`'s organizations could no longer be deleted. The full check caught it; the tests now add their own (`invoices`).
- Copied code that didn't follow the course's own spec: the payment's Accounting button was a filled button that never read "Hide accounting". ui-check caught it against the spec (`invoices`).
- A spec fact written from memory: `company.md` put the Cash panel in the right column, where the course's spec and code put it on the left under Company. ui-check measured it; the course's `settings.md` settled it. AGENTS.md already asks for a spec fact to be read from its source (`invoices`).
- A chart label clipped at a high value: recharts clips a line's dots, and the ledger's "so far" sits 12px above its dot, so Receivable's peak cut it off. ui-check caught it; it goes under the dot when it can't fit (`invoices`).
- A test-only reset that cleared the books and left the opening balance in the settings with no entry. The reviewer flagged it; a test saw Cash at $0.00 with $40,000.00 in the settings (`invoices`).
- A test left out as belonging to a later change that guarded this one: `invoices` dropped the Journal search test that folds "École", as a bill test, and the search had missed non-ASCII capitals on SQLite since then, against R129. Putting it back in `bills` showed it; SQLite now has a `lower()` for every language (`bills`).
- A shared bar that a new section pushed past its width: Purchases made the top bar 56px wider than a 1,280px window, against R74, and no test measured it. ui-check caught it; a new end-to-end test checks every section at 1,280 by 720, and fails without the fix (`bills`).
- Copied code for a part left to a later change: `finance/bills/queries.ts` kept the Money section's `useMoney`, reading a route this change had removed. The reviewer flagged it (`bills`).
