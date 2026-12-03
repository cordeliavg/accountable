The project has not yet started.

## 2026-12-02: Intent agreed

`docs/intent.md` was updated after an interview with the owner: delete options for linked records, default stage probabilities, what Won and Lost do automatically, how activities reach timelines, Won and Lost columns on the board, a selectable dashboard range, and an English/Spanish interface. Second round: Spanish dates, numbers and sample data, required fields, and reopening Won or Lost deals. The business and its scale are left open on purpose. No code yet.

## 2026-12-02: Spec written

`docs/spec.md` has the requirements (R1–R42), data model, API, design (brand tokens with checked contrast ratios, layout and screens), libraries, sample data and tests for the MVP. It opens with eight concerns, now answered. No code yet.

The owner answered the spec's eight concerns: all recommendations accepted, the brand's color order kept for stages, and Spanish dropped from the MVP (now English only; `docs/intent.md` updated to match, with Spanish listed as a later intent).

## 2026-12-02: Mockups

Three mockups of the dashboard and pipeline in `docs/mockups/` (A Ledger, B Midnight, C Studio), each with Playwright screenshots beside the HTML. Waiting for the owner to choose one, to be recorded in `docs/spec.md`.

The owner liked B's structure and charts with A's look and colors, so a fourth mockup, D (`docs/mockups/d-combined/`), combines them and fixes A's board: the dragged card no longer tilts, and headers and cards have more room.

## 2026-12-02: Mockup chosen

The owner chose mockup D (B's structure and charts in A's look), after the empty drop box was removed from its board. `docs/spec.md` now describes D's dashboard and pipeline, records the choice and the reasons, and adds R43 (search on the board). Next: the plan.

## 2026-12-02: Plan written

`docs/plan.md` lists the files that change, seven phases of work (skeleton, backend rules and sample data, API, tables and record pages, pipeline, dashboard, finish), 24 risks and the tests that prove each requirement and risk. A second review added six proposals for gaps in the spec: the funnel's rule for deals that skipped a stage, probability edited along with the stage, deals created at Won or Lost, a stage filter on Deals, the one-time `npm install`, and clicking a card. The owner should confirm them, and they go into `docs/spec.md` before Phase 2. No code yet.
