# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: read this first. It describes the whole product as it stands today, and it is the authority on what Accountable does.
- `docs/changes/<branch name>/`: each change has a folder named after its git branch, with its `intent.md` (what the change is for) and `plan.md` (how it gets built). Read only the current change's folder, the one for `git branch --show-current`. The other folders are past changes: don't read them, since spec.md already holds what they decided. If the current branch has no folder, there's no change folder to read.
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far, and how to install, run, reset and test
- `docs/REVIEW.md`: the review policy
- `docs/STANDARDS.md`: the coding standards. Follow them in every change.

A change that alters what the product does updates `docs/spec.md` in the same branch, so the spec describes the product with the change once it merges.

Update `docs/STATUS.md` when you finish a piece of work

## Testing

- `npm test` runs every test: pytest (backend), Vitest (frontend), then Playwright (end-to-end, in the installed Chrome). It runs all three even if one fails, prints a summary, and exits with 1 if any test failed.
- Run `npm test` before you say a piece of work is finished, and fix failures until it passes. Report the real output.
- It needs nothing else running: Playwright starts its own servers on ports 8100 and 5180 with their own database, so it works while `npm run dev` is open and never touches `data/accountable.db`.
- One part at a time: `npm run test:backend`, `npm run test:frontend`, `npm run test:e2e`. `npm run typecheck` checks the TypeScript.
- Don't leave `.only` in a test: Vitest and Playwright are set to fail on it.
