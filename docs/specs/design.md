# Design

Part of the [Accountable spec](../spec.md). Formats, the theme, the brand and its design tokens, the layout shared by every page, and accessibility.

## Requirements

### Formats

- **R40** The app is in English. Dates and numbers are formatted by the browser's `Intl` with `en-US`, in one shared module:

  |                                   | Example              |
  | --------------------------------- | -------------------- |
  | Date                              | Dec 2, 2026          |
  | Date and time                     | Dec 2, 2026, 3:30 PM |
  | Money                             | $1,234,567.50        |
  | Short money (charts and tiles)    | $1.2M                |
  | Percent                           | 25%                  |
  | A figure that can't be worked out | –                    |

  Every amount is in US dollars. Amounts in tables and on cards show whole dollars, and record pages show cents, including their lists of linked deals.

- **R41** Stage-change and status-change entries are stored as data (from, to), not as sentences, and the frontend writes the sentence. This keeps the door open for other languages.

### Color mode

- **R45** The app has a light mode and a dark mode, and a System choice that follows the device's own setting. A person who hasn't chosen has System (R51).
  - The theme is chosen in the user menu (R50): Light, Dark or System. The choice changes every page at once, without a reload. With System, the app follows the device's light or dark setting, and changes with it while the app is open.
  - Everything follows the mode: pages, panels, tables, forms, charts and their tooltips, the pipeline board, dialogs, toasts, the search results, the user menu, the Sales menu, the Copilot panel and its change cards, the Products screens, and the sign-in screen.
  - The choice is saved for each person, like the dashboard range (R51), so it is kept through a refresh, a restart and on another browser. The browser also keeps a copy, read before the first paint, so a page opens in the saved mode with no flash of the other one. When the two differ, the database wins and the copy is updated.
  - Until the saved theme has loaded, the menu shows the browser's copy, and its theme choices can't be used, so a failed save always has a saved theme to go back to. If it couldn't load, the menu says "Couldn't load your theme. Try again in a moment." under "Theme", and opening the menu again tries to load it again.
  - Quick choices are saved one at a time, in the order they were made, and the screen never shows an older choice while a later one is saving.
  - If saving the choice fails, the app goes back to the saved theme and a message says "Couldn't save the theme: …". While a later choice is still saving, that choice stays on screen; once none is waiting, the app goes back to the last theme the server confirmed, never to one that wasn't saved.

## Brand

The look follows the brand skill. When anything below disagrees with the brand skill, the brand skill wins.

**Fonts**, bundled with `@fontsource`, so no font loads from the internet (Concern 8):

- Instrument Sans for headings and body text.
- Instrument Serif for the one accent line on the dashboard, a greeting that follows the time of day, such as "Good morning".
- JetBrains Mono for amounts, percentages, counts and dates in tables, on cards and in the dashboard figures, with tabular figures so columns line up.

**Design tokens**, as CSS custom properties in `frontend/src/styles/tokens.css`, the one place colors are defined. Each token has a light value and a dark value, and the dark values apply when the page's root element has `data-theme="dark"`. Everything else, charts and stage colors included, takes its colors from the tokens and never writes a color out. Light mode keeps exactly the values it had before dark mode. Dark mode follows the brand skill: a `#04232E` page, black panels and cards, and Sea Mist `#CDD8DB` text, with the brand colors lightened for text instead of darkened.

Text and brand colors:

| Token              | Light              | Dark               | Use                                                                                                                                                                                              | Contrast, light                                          | Contrast, dark                                               |
| ------------------ | ------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------ |
| `--page`           | `#F0F4F5`          | `#04232E`          | page background                                                                                                                                                                                  |                                                          |                                                              |
| `--panel`          | `#FFFFFF`          | `#000000`          | panels, cards, dialogs and toasts (rounded 12px, no outline, a soft shadow)                                                                                                                      |                                                          |                                                              |
| `--ink`            | `#073B4C` Midnight | `#CDD8DB` Sea Mist | text, the Won stage, the current menu pill, the initials button                                                                                                                                  | 12.08:1 on white                                         | 14.44:1 on black, 11.24:1 on page                            |
| `--ink-muted`      | `#4F6F7A`          | `#8BA3AB`          | secondary text                                                                                                                                                                                   | 5.40:1 on white, 4.88:1 on page                          | 7.92:1 on black, 6.17:1 on page, 5.12:1 on a pipeline column |
| `--on-ink`         | `#FFFFFF`          | `#04232E`          | text on an ink fill: the current menu pill, the initials button, the Won funnel bar                                                                                                              | 12.08:1                                                  | 11.24:1                                                      |
| `--on-color`       | `#FFFFFF`          | `#FFFFFF`          | text on Cerulean Deep and Raspberry Deep, the thumb of a switch that is off                                                                                                                      | see those                                                | see those                                                    |
| `--on-bright`      | `#073B4C` Midnight | `#073B4C` Midnight | text on Sea Green, Marigold and Coral fills: primary buttons, the chosen range, funnel bars. The brand gives these fills Midnight text in both modes, while `--ink` turns Sea Mist in dark mode. | 6.40:1 on Sea Green, 7.46:1 on Marigold, 5.13:1 on Coral | the same                                                     |
| `--sea-green`      | `#06D6A0`          | `#06D6A0`          | primary buttons (`--on-bright` text), the chosen range, chart series 1                                                                                                                           |                                                          |                                                              |
| `--sea-green-text` | `#04785A`          | `#4FE3BB`          | Sea Green as text or small icons, the greeting, rising figures, switches and checkboxes that are on                                                                                              | 5.47:1 on white                                          | 13.04:1 on black, 10.15:1 on page                            |
| `--marigold`       | `#FFC145`          | `#FFC145`          | chart series 2, highlights (`--on-bright` text)                                                                                                                                                  |                                                          |                                                              |
| `--marigold-text`  | `#8F6100`          | `#FFD27A`          | Marigold as text                                                                                                                                                                                 | 5.42:1 on white                                          | 14.75:1 on black                                             |
| `--coral`          | `#F78C6B`          | `#F78C6B`          | chart series 3 (`--on-bright` text)                                                                                                                                                              |                                                          |                                                              |
| `--coral-text`     | `#B5492A`          | `#FFA285`          | Coral as text                                                                                                                                                                                    | 5.31:1 on white                                          | 10.76:1 on black                                             |
| `--cerulean`       | `#118AB2`          | `#118AB2`          | information, chart series 4                                                                                                                                                                      |                                                          |                                                              |
| `--cerulean-deep`  | `#0C7191`          | `#0C7191`          | info fills and the Negotiation funnel bar, with white text                                                                                                                                       | 5.55:1 with white                                        | 5.55:1 with white                                            |
| `--cerulean-text`  | `#0C7191`          | `#5EC3E6`          | links, "Due" badges, focus and selected outlines                                                                                                                                                 | 5.55:1 on white                                          | 10.42:1 on black, 8.11:1 on page                             |
| `--raspberry`      | `#EF476F`          | `#EF476F`          | Lost, alerts, chart series 5                                                                                                                                                                     |                                                          |                                                              |
| `--raspberry-deep` | `#C93357`          | `#C93357`          | "Late" and "Overdue" badges, delete buttons, the late card's outline (white text)                                                                                                                | 5.13:1 with white                                        | 5.13:1 with white                                            |
| `--raspberry-text` | `#C93357`          | `#FF7D9B`          | errors and the outline of a field in error, falling figures, the delete icon on hover                                                                                                            | 5.13:1 on white                                          | 8.66:1 on black                                              |

Soft fills, lines and shadows:

| Token                                                           | Light                               | Dark                      | Use                                                                                                                                               | Contrast of its text, light | Contrast of its text, dark |
| --------------------------------------------------------------- | ----------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | -------------------------- |
| `--row-hover`                                                   | `#F7FAFB`                           | `#0B1C22`                 | a table row under the pointer                                                                                                                     | 5.15:1 muted                | 6.59:1 muted               |
| `--field-quiet`                                                 | `#E9EEF0`                           | `#14313B`                 | Lead pills, read-only fields                                                                                                                      | 10.32:1 ink                 | 9.42:1 ink                 |
| `--sea-green-soft`                                              | `#DCF7EE`                           | `#062A20`                 | Customer pills, "Done" badges                                                                                                                     | 4.84:1                      | 9.59:1                     |
| `--marigold-soft`                                               | `#FFF3D6`                           | `#2B2209`                 | Qualified pills                                                                                                                                   | 4.91:1                      | 11.05:1                    |
| `--cerulean-soft`                                               | `#E6F3F7`                           | `#06293A`                 | "Due" badges                                                                                                                                      | 4.89:1                      | 7.52:1                     |
| `--cerulean-faint`                                              | `#F3F9FB`                           | `#071F28`                 | the chosen option card in the delete dialog                                                                                                       | 11.36:1 ink                 | 11.69:1 ink                |
| `--raspberry-soft`                                              | `#FDF2F5`                           | `#2D0B14`                 | the form error box                                                                                                                                | 4.69:1                      | 7.40:1                     |
| `--note`, `--note-ink`                                          | `#FFF6E0`, `#5C4300`                | `#2B2209`, `#FFD27A`      | the delete dialog's notes on what else happens                                                                                                    | 8.64:1                      | 11.05:1                    |
| `--line`                                                        | `#D5E0E3`                           | `#2F4C57`                 | outlines of fields, option cards and secondary buttons                                                                                            |                             |                            |
| `--line-strong`                                                 | `#9FB3BA`                           | `#6A858E`                 | radio rings, the revenue chart's hover line                                                                                                       |                             |                            |
| `--grid`                                                        | `#E3EAEC`                           | `#1F3F4A`                 | chart grid and axis lines, row dividers, the probability bar's track                                                                              |                             |                            |
| `--chart-hover`, `--chart-hover-line`                           | Midnight at 5%, `#CCCCCC`           | Sea Mist at 6%, `#1F3F4A` | the band behind the hovered month in the won and lost chart, and its outline (Recharts' own `#CCC` in light mode)                                 |                             |                            |
| `--tooltip`                                                     | `#FFFFFF`                           | `#14313B`                 | chart tooltips, a step lighter than the black panel in dark mode so they stand out                                                                | 12.08:1 ink                 | 9.42:1 ink                 |
| `--raised`                                                      | `#FFFFFF`                           | `#14313B`                 | the search results and the user menu: they float over panels, so in dark mode they're a step lighter than the black panel, or they'd melt into it | 12.08:1 ink, 5.40:1 muted   | 9.42:1 ink, 5.17:1 muted   |
| `--raised-hover`                                                | `#F7FAFB`                           | `#193A45`                 | the row under the pointer or the keyboard in the search results and the user menu                                                                 | 11.51:1 ink, 5.15:1 muted   | 8.34:1 ink, 4.57:1 muted   |
| `--column`                                                      | `#E5ECEE`                           | `#0D3240`                 | pipeline columns                                                                                                                                  |                             | 9.33:1 ink                 |
| `--column-closed`                                               | `#EAEFF0`                           | `#092B37`                 | the Won and Lost columns                                                                                                                          |                             | 10.22:1 ink                |
| `--column-button`, `--column-button-hover`                      | white at 55% and 60%                | black at 40% and 50%      | "Show 50 more", and "+ Add deal" under the pointer: a see-through step toward the panel color                                                     | 4.99:1 muted, 11.26:1 ink   | 6.47:1 muted, 12.36:1 ink  |
| `--switch-off`                                                  | `#C5D3D7`                           | `#3B5862`                 | a switch that is off                                                                                                                              |                             |                            |
| `--switch-thumb-on`                                             | `#FFFFFF`                           | `#073B4C` Midnight        | the thumb of a switch that is on, over its Sea Green Text track                                                                                   | 5.47:1                      | 7.50:1                     |
| `--overlay`                                                     | Midnight at 35%                     | black at 60%              | behind a dialog                                                                                                                                   |                             |                            |
| `--toast-ink`, `--toast-line`                                   | `hsl(0, 0%, 9%)`, `hsl(0, 0%, 93%)` | `#CDD8DB`, `#2F4C57`      | toast text and outline, through Sonner's own variables. The light values are Sonner's, as before dark mode.                                       | 17.94:1 on white            | 14.44:1 on black           |
| `--shadow`, `--shadow-card`, `--shadow-lift`, `--shadow-dialog` | Midnight at 5% to 25%               | black at 40% to 60%       | panels, cards, a dragged card, dialogs                                                                                                            |                             |                            |
| `--focus`                                                       | Cerulean Deep at 55%                | `#5EC3E6` at 70%          | the focus ring                                                                                                                                    |                             |                            |
| `--paper`, `--paper-muted`                                      | `#FFFFFF`, `#4A6B76`                | the same                  | a quote's preview sheet and its scrollbar: white in both modes, as the document prints (R84)                                                      |                             |                            |

**Tailwind.** The screens that come from the course's code (Products, Quotes and Company settings now; Invoices and Bills later) use Tailwind's utility classes (`frontend/src/finance/tailwind.css`). Its theme gives each of their color names one of these tokens, such as `page` → `--page`, `muted` → `--ink-muted`, `veil` → `--overlay` and `archived` → `--field-quiet`, and has none of Tailwind's own colors, so their screens follow the mode and the contrast rules with no color written in them. Their shadows and mono figures read the tokens directly. Only `frontend/src/finance` is scanned, and Tailwind's base styles (preflight) are left out, so no other screen changes: screenshots of every section, in both modes, were the same before and after it came in. In their place, each books page sits in a `.finance` block whose few resets have no specificity, so they only stand in for the browser's own styles. The course's component classes that this app lacked (`.btn-primary`, `.btn-secondary`, `.input`, `.icon-btn`, `.tick`, `.link`) are drawn to this app's buttons and fields (`components.css`), and where a name was already this app's, such as `.btn` and `.panel`, the screens take this app's. The utilities come after `app.css` and outside any CSS layer, so a utility such as `p-2` wins over a rule of this app's such as `.panel`'s padding. A unit test checks that every color name those screens use is one of the tokens. The one exception is the quote documents' paper and its own ink, which show what the customer prints, so they're the same in both modes: the sheet around a preview is `--paper`, and the drawing's own colors come from `shared/document-designs.json`, outside `frontend/src` (R84). Keyboard focus on those screens is this app's ring, `--focus`.

The ratios are worked out with the WCAG formula (Concern 4). Every text and background pair in the app reaches 4.5:1 in both modes, stage pills and the form error box included, and a unit test (`frontend/src/styles/tokens.test.ts`) works each pair out from the token file, in both modes. It also checks that the thumb of a switch that is on reaches 3:1 against its track, WCAG's rule for things that aren't text. The same test checks that every token has a light and a dark value and that no other file in `frontend/src` writes a color out. Test files are left out of that check, as the course left them: their colors are data, such as an accent color a person types (the owner's decision, in `quotes`).

**Rules:**

- No border on one edge of a panel, and no single line across the top of the page.
- Gradients only in chart area fills, and lightly there.
- Stage colors follow the brand's order (Concern 3): New is Sea Green, Qualified Marigold, Proposal Coral, Negotiation Cerulean, Won the ink color (Midnight, or Sea Mist in dark mode) and Lost Raspberry. Each stage always appears as a color dot plus its name, never color alone. A stage pill is the stage's color at 9% over the panel, with the stage's text token as its text.

**Tone:** plain words and short labels, such as "Add deal", "Log activity", "Mark done", "Delete everything". No exclamation marks. Money always appears with its currency.

## Layout

- The page fills a laptop or desktop screen, at least 1280px wide. Content is up to 1440px wide and centered.
- **Top bar:**
  - The Accountable wordmark on the left.
  - The sections in the middle, grouped (R74). The current one is a filled ink pill with `--on-ink` text (Midnight with white text, or Sea Mist with page-colored text in dark mode), with no underline.
  - On the right, the Copilot button (R57), the search box (R52) and the initials button, which opens the user menu (R50).
- Each page has its title on the left and its main action (an Add button) on the right, with panels below.
- **The Copilot panel** (R57), when it's open, sits on the right below the top bar, and the page's content narrows to the space left of it.

### The top bar's groups

- **R74** The top bar's sections are grouped, so it fits at 1,280px as the app grows. The CRM's five (Dashboard, Organizations, Contacts, Deals, Pipeline) are links as before. After them, **Sales** opens a menu of its sections: Quotes and Products now, and Invoices once it comes. **Purchases**, for Bills, appears once Bills is built. A group shows only the sections built so far.
  - The group's button looks like a section link, with a small chevron. While one of its sections is open, it's the filled ink pill, like the current section, and its menu marks that section with a check; both tell screen readers it's the current page. Its menu floats in `--raised`, like the user menu, and works from the keyboard: arrow keys, Enter and Escape, with focus back on the button.

## Screens

Each area file describes its own screen: [the dashboard](dashboard.md), [the tables and record pages](records.md), [the pipeline](pipeline.md), [the delete dialog](deleting.md), [the sign-in screen and the user menu](accounts.md), [the search results](search.md), [the Copilot panel](copilot.md) and [the Products screens](products.md). These parts are shared by every screen:

- **Dialogs.** Forms and the delete dialog are centered modal dialogs.
  - They keep focus inside, Escape closes them, and focus returns to the button that opened them.
- **Messages.** Short toasts at the bottom right confirm saves and deletes and explain errors. They follow the theme.
- **Server unreachable.** When the app can't reach its server, a Raspberry banner at the top of the page says "Can't reach the Accountable server. Check your internet connection and try again." The same message comes with any save that couldn't be sent.

## Accessibility

- WCAG 2.1 AA for text contrast in both modes, as the token tables show. A unit test checks it.
- Every control works from the keyboard, focus is always visible, and every icon button has a label. The initials button's label says it's the account menu and whose it is (R50).
- Charts have a summary for screen readers, and the figures they show are also on the screen as text.

## Mockup

The screens in this spec follow mockup **D, Combined** (`docs/mockups/d-combined/`), chosen by the owner on 2026-12-02: the structure and charts of B (Midnight) in the look and colors of A (Ledger). From B it takes the hero panel beside the revenue chart, the stacked pipeline bar, the stepped funnel, the grouped follow-ups and the cards with a probability bar; from A, the light page, the white panels, the pill menu and the soft grey columns. Mockups A, B and C stay in `docs/mockups/` for reference. Dark mode has no mockup: it keeps mockup D's layout with the brand skill's dark surfaces. `docs/screenshots/` has the app's own dashboard and pipeline at 1440px, in light mode.

The app matches mockup D in layout, spacing, color and type, not number for number: its figures come from the sample data. The sign-in screen, the user menu, the search results, the Copilot panel and the Products screens have no mockup. They follow the brand skill and their descriptions in their area files.

## Known limits

- The browser's copy of the theme belongs to the address the app is opened at. The first visit at a new port, or at `127.0.0.1` instead of `localhost`, can show the device's mode for a moment before the saved theme loads.
- On a browser several people share, the sign-in screen and the first moment after signing in use the theme of the last person who signed in there.
