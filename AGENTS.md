# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Testing

- `npm test` runs every test: pytest (backend), Vitest (frontend), then Playwright (end-to-end, in the installed Chrome). It runs all three even if one fails, prints a summary, and exits with 1 if any test failed.
- Run `npm test` before you say a piece of work is finished, and fix failures until it passes. Report the real output.
- It needs nothing else running: Playwright starts its own servers on ports 8100 and 5180 with their own database, so it works while `npm run dev` is open and never touches `data/accountable.db`.
- One part at a time: `npm run test:backend`, `npm run test:frontend`, `npm run test:e2e`. `npm run typecheck` checks the TypeScript.
- Don't leave `.only` in a test: Vitest and Playwright are set to fail on it.
