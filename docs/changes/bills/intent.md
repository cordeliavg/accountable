# Intent: Bills

## Problem

Since `invoices`, the team can see what customers owe and what they've paid, and the books record every invoice and payment. But nothing records what the business owes in turn: which supplier bills are unpaid, when they're due, which are overdue, or what the business spends. The books have Payable and six expense accounts that nothing posts to, and the fourth of the course's checks, Payable against the unpaid bills, waits for them. The course's own line of the app (`week2day4-end`) already has bills, built and tested, with their postings.

## Proposed outcome

The fourth of the books changes (see `docs/changes/products/intent.md`, "Order of the books changes"). It brings the course's bills the way `products`, `quotes` and `invoices` brought theirs: its code as it is, joined to this app through the bridge.

**Bills** (the course's `bills.md`, E1 to E19, E25 and E26):

- A bill records a supplier's bill: the supplier, which is any organization, the supplier's own bill number, unique for that supplier ignoring case, a bill date, a due date 30 days later unless changed, the amount before tax and the tax as the supplier charged it, a category from a fixed six (Software, Contractors, Travel, Office, Marketing, Other), notes, and whether it's paid and when.
- An unpaid bill is overdue once its due date is before today. Mark paid asks for the date it was paid; Mark unpaid undoes it, with an Undo.
- Under a new **Purchases** group in the top bar, after Sales (R74, the owner's decision in `products`), a Bills section has a table with a status filter (All, Unpaid, Overdue, Paid), opening on Unpaid by due date. Each bill has its page, with an Accounting panel, and add, edit and delete through a form in a dialog.
- An organization's page gets a Bills panel with Add bill. A bill holds its supplier, so an organization with bills can't be deleted.

**The books, completed** (the course's J5, J6, J9 and J11 for bills):

- A bill posts its expense and Payable on its bill date, and its payment from Cash on the date it was paid; a change, an unpaid or a delete reverses what it touched, as the course's postings do.
- The fourth check, Payable equals the unpaid bills, joins `test_books_checks.py` with the course's tests left out in `invoices`, and the Journal's search and labels name a bill's supplier.

**The bridge, extended:**

- A bill holds its supplier organization, through the holds `quotes` and `invoices` already use, so this app's delete dialog says why.
- Bills are recorded as whoever made them (R49), and the sample ones as "Sample data".

## Owner's decisions (taken by Claude, on the owner's standing instruction of 2026-12-11 to decide as recommended)

1. **The dashboard's Money section comes with `reports`**, as in `invoices` (decision 2 there): the course's E20 to E24, what we owe, the 30-day timeline and spending by category, read invoices and bills together with the cash flow, so they come once with them.
2. **The sample suppliers are the course's six new organizations** (an office landlord, a hosting company, a software vendor, a contractor, a travel agent and a marketing agency), with no contacts or deals, **and four of this app's sample customers send bills too**, as four of the course's do, so some organizations are both. The four are customers that already have issued invoices, so no organization that could be deleted before becomes held; Brightwater Clinics stays free for the delete tests.
3. **Bills aren't in the top bar's search**, as quotes and invoices aren't.
4. **The migration posts the entries of bills that already exist** is moot: its tables are new, as in `invoices`, so it has nothing to post (R125).

## Constraints

- The course's code is reused, not rewritten. Changes to it are limited to where it meets this app, and each one is listed in the plan.
- The design stays this app's, in light and dark mode, and copied pages follow AGENTS.md's "Code copied from the course": no padding of their own, the main button at the right, every theme value and preflight reset they need present here.
- Bills follow this app's rules: sign-in on every route (R47), who added and changed it (R49), saves one at a time (R3), the person's own today for Overdue (R56), errors in the API's shape.
- Every write button ignores a second press, and every copied dialog gives focus back to its opener, each with its test.
- The migration only adds tables, so code from before it still runs (R2). Amounts are BIGINTs.
- The sample data includes bills over the last 12 months from the sample suppliers, most paid, some unpaid and a few overdue, with their entries, so the books' four checks hold on it.

## Not in this change

- The dashboard's Money section (decision 1), the cash flow, Profit and loss, the Balance sheet and Aged balances: `reports`.
- Purchase orders, receipts, approving bills, paying part of a bill, recurring bills, attaching a scan.
- The Copilot's tools for the books features: a later change, as planned.

## Success criteria

1. `npm run check` passes, with the course's bills tests and its bill postings' tests running in it.
2. A bill can be added, edited, marked paid on a chosen date, marked unpaid and paid again, and deleted, and each posts exactly the course's entries.
3. A bill number used twice for the same supplier is refused, through the page, the API and the database.
4. An unpaid bill past its due date shows as Overdue in the table, on its page and on its organization's panel.
5. The four checks hold on the sample data and after every kind of bill change: Payable equals the unpaid bills.
6. An organization with bills can't be deleted, and its delete dialog says why.
7. The new screens follow this app's design in both modes and line up with the top bar, and every existing screen looks as it did, apart from the new panel and menu.
