# Intent: The reports and the Money section

## Problem

Since `invoices` and `bills`, Accountable keeps double-entry books of everything that moves money, and the Journal and the ledgers show every entry. But nobody can yet see the answers the books exist for: is the business making a profit, what does it own and owe on a given day, who owes it money and for how long, and how much cash will it have in the coming months. The dashboard still says nothing about money. The course's own line of the app (`week2day4-end`) already has all of it, built and tested: Profit and loss, the Balance sheet, Aged balances, the cash flow and the dashboard's Money section.

## Proposed outcome

The fifth and last of the books changes (see `docs/changes/products/intent.md`, "Order of the books changes"). It brings the course's reports the way the earlier changes brought theirs: its code as it is, joined to this app through the bridge.

**The dashboard's Money section** (the course's `cash-flow.md` Y1 to Y22, `invoices.md` V29 to V32 and `bills.md` E20 to E24), under the dashboard's own part:

- the cash flow: money in and out in each of the last 12 months and the cash balance at each month's end, from the opening balance, carried on as a forecast for the next three months from the open invoices and unpaid bills, with the likely deals on top if wanted, and the entries behind any month;
- what customers owe us, how much is overdue and how late, and the payments received each month;
- what we owe suppliers, what's overdue, the bills due in the next 30 days, and spending by category each month.

**Three reports in the Accounting group** of the user menu, beside the Journal (the course's `profit-and-loss.md`, `balance-sheet.md` and `aged-balances.md`):

- **Profit and loss:** a chart of the last 12 months' revenue, expenses by category and profit, and the statement for a chosen month, quarter or year, each figure with its change from the period before, and the entries behind any figure.
- **Balance sheet:** what the business owns beside what it owes and what belongs to the owner, on any day of the last 12 months chosen on a slider, with each side's total and the entries behind any figure.
- **Aged balances:** what customers owe and what the business owes, by organization and by how late, on any day up to today.

**The bridge, extended:** the reports read this app's deals for the likely deals (its stages, probabilities and values in cents), its dashboard sits above the Money section, and each area gives the cash flow its money as the course's areas do.

## Owner's decisions (taken by Claude, on the owner's standing instruction of 2026-12-11 to decide as recommended)

1. **The Money section goes under this app's dashboard**, which keeps its own figures and charts above it, as the course placed its Money section under its own sales charts.
2. **The Accounting group lists Profit and loss, Balance sheet, Journal and Aged balances**, in the course's order, and `/accounting` opens Profit and loss, as in the course.
3. **The likely deals are this app's open deals**, each at its own probability and its value in cents, to the cent, as this app's expected revenue is worked out (`money.expected_cents`), so the cash flow's likely deals agree with the dashboard's expected revenue, where the course rounded each to whole dollars.

## Constraints

- The course's code is reused, not rewritten, and each change to it is listed in the plan.
- The design stays this app's, and copied pages follow AGENTS.md's "Code copied from the course": no padding of their own, the main button at the right, every theme value and preflight reset they need present, the top bar still fitting at 1,280px.
- Every copied dialog gives focus back to its opener, and every test of that or of a double press is seen to fail without what it guards.
- Reports only read: no route here writes anything.
- At the R42 volumes, each report's and the Money section's data arrives in under 200ms, as the course holds it to.
- The dashboard's existing figures and charts look as they did.

## Not in this change

- Budgets, comparing two dates, financial ratios, a cash basis view, exporting or printing a report.
- Statements or reminders sent from Aged balances.
- Cash flow scenarios, forecasting bills that haven't arrived, more than one bank account.
- The Copilot's tools for the books features: the next change.

## Success criteria

1. `npm run check` passes, with the course's reports, cash flow and Money section tests running in it.
2. On the sample data, the books' Cash on today equals the cash flow's Cash today, to the cent (the course's J13).
3. Profit and loss's figures, the Balance sheet's two sides and Aged balances' totals match the books, and the Balance sheet balances on every day of the slider.
4. Aged balances' totals equal Receivable and Payable on the chosen day.
5. The Money section's figures match the invoices and bills, and the dashboard's own part looks as it did.
6. The new screens follow this app's design in both modes, line up with the top bar, and every existing screen looks as it did, apart from the dashboard's new section and the menu.
