# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected, what the checks caught, ui-check's last report (`.playwright-mcp/ui-check-report.md`) and any test that failed only sometimes. Earlier changes' mistakes are in "Seen once" below, and in the review-fix sections of `docs/STATUS.md`. Before counting a finding, confirm it: a reviewer's "unverified" or a guessed cause is not yet a mistake. Look for older instances too: a mistake first noticed now may have been made in an earlier change.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. A flaky test counts as a tool: find its cause and fix the test. Then take it off "Seen once".
   - Put the correction where the mistake is made. The build reads AGENTS.md and the area files; only the reviewer reads REVIEW.md. A correction in REVIEW.md alone catches the mistake after it's made, so if one comes back after it was corrected there, add a build-time rule or a test as well.
3. Add each mistake seen for the first time to "Seen once", in a line: what happened, and the change it happened in. Give a cause only once it's proven, and say how.
4. Remove anything out of date.
5. Record in `docs/STATUS.md` what this round changed in the harness.
6. Improve this file, so that the next round makes a better change. Keep this as the last step.

A claim about layout, from the reviewer or ui-check, is confirmed by measuring it in the running app (a bounding box, a computed style, a scroll width) before it's counted or fixed: in `products`, one such claim held and one didn't.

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
- Copied dialogs that left focus on `body` after Escape: Radix gives focus back only to a `Dialog.Trigger`, and the course's dialogs open from their own buttons. ui-check caught it (`products`).
- A checkbox drawn by hand in Sea Green, about 1.7:1 on white when ticked, instead of the browser's own in Sea Green Text. ui-check caught it (`products`).
- A ui-check finding marked "Broken" that measuring disproved: it said the tables couldn't scroll sideways beside the Copilot, but `main` has `overflow-x: auto` (`products`).
