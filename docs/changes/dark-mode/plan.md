# Plan: dark mode

This plan builds what `intent.md` asks for and what `docs/spec.md` now describes: R45, the two token tables in section 5, and the `color_mode` setting. It adds no dependencies. Sonner, Radix and the inline icons already cover what's needed.

## Files that change

**Backend**

- `backend/accountable/schemas.py`
  - a `ColorMode` literal (`light`, `dark`);
  - `SettingsIn` with both fields optional, refusing a body with neither;
  - `color_mode` messages in `REQUIRED` and `MESSAGES`.
- `backend/accountable/api/settings.py`: `color_mode()` reads the setting, defaulting to `light`. GET returns both settings. PUT writes only the fields it is sent and returns both settings. No migration is needed, because `settings` is already a key/value table.
- `backend/tests/test_api.py`, `backend/tests/test_seed.py`: see Proof.

**Frontend: colors**

- `frontend/src/styles/tokens.css`
  - every token in the spec's two tables, with its light value in `:root` and its dark value in `:root[data-theme="dark"]`;
  - `color-scheme: light` and `color-scheme: dark`, so the browser's own controls (scrollbars, date pickers, checkboxes) follow the mode.
- `frontend/src/styles/app.css`:
  - The 24 color literals become tokens: `#fff`, `#e9eef0`, `#fff3d6`, `#dcf7ee`, `#f7fafb`, `#fdf2f5`, `#f3f9fb`, `#d5e0e3`, `#9fb3ba`, `#fff6e0`, `#5c4300`, `#c5d3d7`, the overlay and dialog shadows, and the column buttons.
  - Text uses of `--cerulean-deep` and `--raspberry-deep` (links, `.linkbtn`, `.badge.soon`, `.field .error`, `.formerror`, `.mini .d.down`, `.iconbtn.danger:hover`) move to `--cerulean-text` and `--raspberry-text`.
  - The current menu pill uses `--ink` and `--on-ink`.
  - Sonner's own color variables on `[data-sonner-toaster]` are mapped to tokens.
  - A style for the toggle.
- `frontend/src/lib/stages.ts`: `STAGE_COLORS` and `STAGE_TEXT_COLORS` hold `var(--…)` references instead of hex. Won becomes `var(--ink)`.
- `frontend/src/components/StagePill.tsx`: the pill background becomes a 9% `color-mix()` of the stage color over transparent. Today it is the hex color with `17` appended, which can't work with a `var()`.
- `frontend/src/pages/dashboard/RevenueLine.tsx`, `WonLostBars.tsx`, `Funnel.tsx`: every hex becomes a token reference. That covers the series, grid, axis, cursor, dots, the gradient's stops, labels and the funnel fills. The Won funnel bar uses `--ink` and `--on-ink`.

**Frontend: the mode itself**

- `frontend/index.html`: a small classic `<script>` in `<head>`. Before first paint, it reads the browser's copy of the mode and sets `data-theme` on `<html>`. The attribute goes on `<html>` so that Radix dialogs, Sonner toasts and dnd-kit's drag overlay, which all render outside the app's root, follow it too.
- `frontend/src/lib/colorMode.ts` (new): the storage key, reading the browser's copy while ignoring anything that isn't `light` or `dark`, and `applyColorMode(mode)`, which sets the attribute and the copy.
- `frontend/src/api/types.ts`: a `Settings` type with `dashboard_range` and `color_mode`.
- `frontend/src/api/hooks.ts`:
  - `useSettings` returns `Settings`;
  - `useSaveRange` merges into the cached settings instead of replacing them;
  - new `useSaveColorMode`, with the same optimistic update and rollback as the range and the toast "Couldn't save the color mode: …".
- `frontend/src/App.tsx`: once the settings load, applies the saved mode, so the database wins over the browser's copy.
- `frontend/src/components/TopBar.tsx`: the toggle at the right end. It shows a moon with the label "Switch to dark mode", or a sun with the label "Switch to light mode", and the same label as its tooltip.
- `frontend/src/components/Icon.tsx`: `moon` and `sun` paths.

**Tests**

- New: `frontend/src/styles/tokens.test.ts`, `frontend/src/lib/colorMode.test.ts`, `e2e/color-mode.spec.ts`.
- Changed: `frontend/src/components/TopBar.test.tsx`, `frontend/src/pages/DashboardPage.test.tsx`.

**Docs**

- `docs/changes/dark-mode/`: `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png`.
- `docs/STATUS.md`: what's done.
- `docs/spec.md`: already describes the change. It is updated only if building this turns up a difference, such as a token value adjusted after the by-eye check.

## Order of work

Each phase ends with `npm run check:quick` passing before the next one starts.

### Phase 0: baseline

1. With fresh sample data, take Playwright screenshots at 1440px of every screen in light mode: the dashboard, the three tables, a record page of each kind, the pipeline, a form showing errors, the delete dialog with its checklist, a toast and a chart tooltip. These go in the scratchpad and aren't committed. They are the reference for "light mode looks exactly as it does today".

### Phase 1: every color in tokens, light mode unchanged

1. First, a quick test in Chrome: does a Recharts `stroke="var(--sea-green)"`, and a gradient `stop-color` written the same way, draw the token's color? This decides how charts take their colors (Risk 2).
2. Add the new light tokens to `tokens.css`, with values copied exactly from today's code.
3. Replace every color literal in `app.css`, `stages.ts`, `StagePill.tsx` and the three charts with tokens, and split the text uses of the deep shades.
4. Add `tokens.test.ts` with the no-literals check and the light contrast pairs.
5. Take the Phase 0 screenshots again and compare them pixel by pixel. Every screen must be identical. Any difference is fixed before moving on.

### Phase 2: the setting in the backend

1. Update `schemas.py` and `settings.py`.
2. Write the backend tests, including the seed putting the mode back to light.

### Phase 3: switching modes in the frontend

1. Add the `:root[data-theme="dark"]` values from the spec, plus `color-scheme`.
2. Add `colorMode.ts` and the script in `index.html`.
3. Update the `Settings` type, fix the merge in `useSaveRange`, and add `useSaveColorMode`.
4. Apply the saved mode in `App.tsx`, and add the toggle and its icons.
5. Map Sonner's variables to tokens.
6. Extend `tokens.test.ts` to both modes and to check that every token is defined in both. Write the unit tests for `colorMode`, the toggle and the hooks.

### Phase 4: end to end, by eye, screenshots

1. Write `e2e/color-mode.spec.ts`.
2. With `npm run dev`, go through every section in dark mode as a salesperson would. Check:
   - tables and their hover;
   - forms with errors, and read-only fields;
   - the delete dialog with all three choices and the checklist;
   - toasts, both success and error;
   - each chart and its tooltip;
   - pipeline columns, late cards, dragging with the mouse and the keyboard;
   - focus rings, the switch on and off, and the timeline's system entries.

   Fix what doesn't look right. If a fix changes a value in the token tables, update the spec in the same commit.
3. Save the four screenshots at 1440px with fresh sample data.

### Phase 5: finish

1. Run `npm run check` (with end-to-end) and report its real output.
2. Update `docs/STATUS.md`.
3. Review the change following `docs/REVIEW.md`, fix what it finds, then follow `docs/IMPROVE.md` before the merge.

## Risks

1. **Light mode drifts during the token refactor.** The stage pill's alpha moves from hex `17` (23/255, 9.02%) to `color-mix()`, which can round differently. A missed literal or a wrong mapping would also change a color. *Mitigation:* the Phase 0 baseline and the pixel comparison in Phase 1. If `color-mix` differs, use 9.02%.
2. **Chart colors through SVG attributes.** Recharts puts colors in SVG presentation attributes. I'm not certain every one of them, gradient stops especially, accepts `var()` in Chrome. *Mitigation:* the test at the start of Phase 1. If it fails, the charts get their colors through `style` or CSS classes instead, still from the tokens.
3. **The range save wipes the cached mode.** `useSaveRange` currently does `setQueryData(["settings"], { dashboard_range })`. With a second setting, that drops `color_mode` from the cache, and the screen would flip to light while the range saves. *Mitigation:* merge in both hooks, with a unit test that saves the range and checks the mode is still there.
4. **Changing `PUT /api/settings` breaks saving the range.** Making `dashboard_range` optional changes its validation. *Mitigation:* the existing range tests keep passing, and new tests cover a body with only one field and a body with neither.
5. **Flash of the wrong mode.** Vite's module scripts run after first paint, so the browser's copy must be read by a classic inline script in `<head>`. The copy can still be wrong after `npm run seed` or at a new address, and then the page corrects itself once the settings load. That is the known limit in the spec. *Mitigation:* an end-to-end test that holds back the settings response and checks the page is already dark.
6. **Things that don't take colors from our CSS.** Sonner has its own palette, and native controls, scrollbars and Chrome's autofill have theirs. *Mitigation:* Sonner's variables mapped to tokens, `color-scheme` on the root, and the Phase 4 check by eye.
7. **Black panels barely stand apart from the dark page** (1.29:1). The brand skill asks for exactly this. *Mitigation:* check by eye in Phase 4. If it doesn't work, raise it with the owner rather than change the brand on our own.
8. **The mode leaking between end-to-end tests.** *Mitigation:* `/api/test/reset` empties the settings table, so the mode goes back to light, and each Playwright test gets a fresh browser context, so the browser's copy starts empty. `color-mode.spec.ts` resets before each test, not once per file.
9. **Non-text contrast stays out of scope.** The switch when off is 2.76:1 on black, below WCAG's 3:1 for things that aren't text, and light mode has the same issue today. Fixing it would change light mode, which the intent forbids, so it's left for a later change.

## Proof

**Backend (pytest)**

- `test_api.py`:
  - GET `/api/settings` returns `color_mode: "light"` with nothing saved;
  - a PUT of `color_mode: "dark"` is saved and read back;
  - a PUT of only `dashboard_range` leaves `color_mode` as it was, and the other way round;
  - `color_mode: "blue"` is refused with the field message;
  - a body with neither field is refused;
  - the existing range tests still pass.
- `test_seed.py`: after the seed, `color_mode` is `light`.

**Frontend (Vitest)**

- `tokens.test.ts`:
  - every text and background pair in the spec's tables reaches 4.5:1 in light mode and in dark mode, worked out with the WCAG formula from the values in `tokens.css`;
  - every token has both a light and a dark value;
  - no file in `frontend/src` other than `tokens.css` contains a color literal (hex, `rgb()` or `rgba()`), so colors stay in one place.
- `colorMode.test.ts`:
  - `applyColorMode` sets `data-theme` and the browser's copy;
  - reading the copy gives `light` for a missing or unknown value.
- `TopBar.test.tsx`:
  - the toggle is there, with the label "Switch to dark mode" in light mode and "Switch to light mode" in dark mode;
  - clicking it saves the other mode;
  - it works from the keyboard.
- `DashboardPage.test.tsx` (where range saving is tested today):
  - saving the range keeps the cached `color_mode`;
  - a failed mode save goes back to the saved mode and shows "Couldn't save the color mode: …".

**End to end (Playwright, `e2e/color-mode.spec.ts`)**

- The app starts in light mode. The toggle switches to dark: `<html>` has `data-theme="dark"`, the page background is `#04232E` and a panel is black. After a reload, it is still dark.
- In dark mode, every section is dark and has the toggle: Dashboard, Organizations, Contacts, Deals and Pipeline. A dialog and a toast opened in dark mode are dark too.
- Toggling back gives light mode, which is still light after a reload.
- **No flash:** with dark saved, the settings response is held back, and the page is already dark before it arrives.
- **The database wins:** with the browser's copy set to dark and the database saying light, the page ends up light and the copy is updated.
- **A failed save:** with the PUT forced to fail, the mode goes back and the error toast appears. The console error this causes is allowed only in this test.

**Outside the test suites**

- Phase 1's pixel comparison shows light mode is identical to the baseline.
- The four screenshots are saved in `docs/changes/dark-mode/`.
- Phase 4's check by eye is done in a real browser.
- `npm run check` passes, and its real output is reported.
