# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice. The choice is saved in the database's settings table, like the dashboard range (R3, R36), which is the source of truth. A copy is kept in the browser's localStorage only so the first paint is already in the right mode, with no flash of light mode while the setting loads.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Dark mode follows the brand skill as written: page `#04232E`, black panels and cards, Sea Mist `#CDD8DB` text. Whatever is filled with Midnight today (the Won stage, the active menu pill, the Won funnel bar) gets a lighter replacement in dark mode, which the plan picks.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. A unit test checks every text and background pair in the tokens against WCAG 4.5:1, in light and in dark mode.
4. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
