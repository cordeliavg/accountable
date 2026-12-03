# Mockups of the dashboard and pipeline

Takes on `docs/spec.md` and the brand skill, sharing the same made-up sample data (`shared/data.js`, with "today" as Dec 2, 2026). Every company and person in them is invented. Open the HTML files in a browser (the fonts load from Google Fonts here; the app itself bundles them). Each screenshot sits beside its HTML, taken with Playwright in Chrome at 1440px wide.

| Mockup | Dashboard | Pipeline | The idea |
|---|---|---|---|
| A, Ledger | `a-ledger/dashboard.png` | `a-ledger/pipeline.png` | Calm and close to the spec's layout: a pill menu across the top, five figure tiles, then charts in white panels. On the board, columns sit in soft grey wells and cards show value, date, and late deals clearly. |
| B, Midnight | `b-midnight/dashboard.png` | `b-midnight/pipeline.png` | Bolder: a Midnight top bar and a dark hero panel with the main figures beside the revenue chart, a stepped funnel and a stacked pipeline bar. On the board, each column has a solid stage-colored header, and cards show a probability meter; late cards get a Raspberry outline. |
| C, Studio | `c-studio/dashboard.png` | `c-studio/pipeline.png` | Editorial and dense: a sidebar menu, a large serif greeting, the This year range, a 12-month revenue line, won and lost bars above and below one line, and a column funnel. On the board, each column is a white panel with its value large at the top and compact two-line cards. |
| D, Combined | `d-combined/dashboard.png` | `d-combined/pipeline.png` | Asked for by the owner after seeing A to C: B's structure and charts (hero panel with the main figures beside the revenue chart, stacked pipeline bar, stepped funnel, follow-ups grouped into overdue and coming up; cards with a probability meter and a Raspberry outline when late) in A's look and colors (light page, white panels, pill menu). The board fixes A's two faults: the dragged card no longer tilts, and the column headers and cards have more room. The empty drop box was then removed too. **Chosen.** |

A to C show a card being dragged and the gap where it will land, and all four show the Late badge, Won and Lost limited to the last 90 days, and the board's and each column's totals.
