# Intent: Products, and the bridge for the books features

## Problem

Accountable is a sales CRM. The team also needs to quote, invoice and pay bills, and they need a price list to quote from. Those features already exist, built and tested in the course's own line of the app (the `week2day4-end` branch): Products, Quotes, Invoices and Bills, with the bookkeeping behind them and its reports. But that line is a separate app. It was built from nothing alongside this one, from a common start with no code in it, so a `git merge` of the two branches mixes two complete apps: 75 files in conflict, two sign-ins, two APIs and two chains of migrations on one database. Rewriting those features from nothing would waste working, tested code.

## Proposed outcome

The books features come into this app one branch at a time, by bringing their code as it is and adapting only where it meets this app, so they look and behave like the rest of Accountable. This change brings the first, Products, and builds the bridge every later one reuses.

**Products** (as in `week2day4-end`'s `docs/specs/products.md`, rewritten as this spec's requirements):
- A price list: what the business sells, each with a name, a description and a unit price in US dollars and cents. A name is required and unique, ignoring case in any language.
- A Products table, with search, sorting and paging like the other tables, and "Show archived".
- Add and Edit in a dialog form. A product's page shows its price, its description, and who added it and last changed it.
- Products are archived and restored, never deleted.
- Products appear in the top bar's search, except archived ones.
- In the top bar, the sections are grouped: the CRM's five as today, then **Sales**, holding Products now and Quotes and Invoices later. **Purchases**, for Bills, comes with the `bills` change. Grouped, the bar still fits at 1,280px beside the Copilot button and the search.

**The bridge** (built here, reused by the later branches):
- The course's backend modules are copied as they are. Where they meet this app, they use its tables (organizations, contacts, deals, users), its sign-in (`CurrentPerson`), its "who added and changed it" (R49), its rule that saves run one at a time (R3), and the person's own "today" (R56), through a few small bridge modules rather than edits all over their code.
- The course's screens are copied as they are, with their styling library (Tailwind) turned to this app's design tokens, so they take its colors, fonts and dark mode. Tailwind's base styles are left out, so no existing screen changes.
- The course's own tests come too, adapted to this app's test setup, so `npm run check` runs them.
- Each feature gets one migration, after this app's own, rather than the course's history of steps.

## Order of the books changes

1. `products` (this change): Products and the bridge.
2. `quotes`: the company's details and numbering, quotes and their PDF.
3. `invoices`: the bookkeeping that invoices and bills write to, invoices, and turning a quote into an invoice.
4. `bills`: bills to pay.
5. `reports`: the profit and loss, the balance sheet, the cash flow and the aged balances.

Each is its own branch, with its own intent, spec and plan, and passes `npm run check` before it merges.

## Constraints

- The course's code is reused, not rewritten. Changes to it are limited to where it meets this app, and each one is listed in the plan.
- The design stays this app's: its tokens, fonts, light and dark mode, and the brand skill. No color is written outside `tokens.css`, and the contrast test covers any new token.
- Products follow this app's rules like every other record: sign-in on every route (R47), who added and changed it (R49), saves one at a time (R3), errors in the API's shape, and the host check.
- New dependencies, each justified in `libraries.md`: Tailwind CSS and `lucide-react`, the course's styling and icons, so its screens come over unchanged.
- The migration works with the code from before it as well as after it (R2), since `npm run dev` and Render share the database.
- The sample data includes products, so `npm run dev:offline`, the tests and ui-check have some.

## Not in this change

- Quotes, invoices, bills, the bookkeeping and its reports: the later changes above.
- The Copilot's tools for products: a later change, once quotes and invoices are in.
- Prices in other currencies, stock levels, product categories.

## Success criteria

1. `npm run check` passes, with the course's own products tests running in it.
2. Products can be added, edited, searched, sorted, archived and restored, and a taken name is refused.
3. A product's page shows its price, its description, and who added and last changed it.
4. The top bar's search finds products by name, and leaves archived ones out.
5. The top bar groups Products under Sales, and fits at 1,280px beside the Copilot button and the search, in light and dark mode.
6. The Products screens follow this app's design in both modes, and every existing screen looks as it did.
