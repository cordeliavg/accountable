# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. Earlier changes' mistakes are in "Seen once" below, and in the review-fix sections of `docs/STATUS.md`.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. Then take it off "Seen once".
3. Add each mistake seen for the first time to "Seen once", in a line: what happened, and the change it happened in.
4. Remove anything out of date.
5. Record in `docs/STATUS.md` what this round changed in the harness.
6. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Seen once

- A figure written into the spec before it was worked out: a contrast ratio estimated as 7.48:1 was 7.50:1 (`dark-mode`).
- A test that checks a file's source text instead of what the app does: `colorMode.test.ts` read `index.html` (`dark-mode`).
- One Playwright file run as `npx playwright test <file>`, without `-c e2e/playwright.config.ts`, so it looked for a downloaded browser instead of the installed Chrome (`dark-mode`).
- A flaky end-to-end test: "dragging with the keyboard, and Escape cancels" checks the slide before it has started. It failed 1 of 15 runs on `main` and 2 of 15 on the branch. To tell a flaky test from a broken one, run it with `--repeat-each` on `main` and on the branch (`dark-mode`).
