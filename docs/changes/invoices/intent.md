# Intent: Invoices, payments and the books

## Problem

Since `quotes`, the team can send a customer a price and see the customer's yes turn the deal to Won, but billing still happens outside the app. Nobody can see what customers have been billed, what they've paid, what they still owe or which invoices are overdue, and an accepted quote's lines are typed again somewhere else. Nothing keeps books either, so nobody can check that the money adds up the way an accountant would. The course's own line of the app (`week2day4-end`) already has invoices, payments, the invoice from a quote, the opening balance and double-entry books with a Journal and ledgers, built and tested.

## Proposed outcome

The third of the books changes (see `docs/changes/products/intent.md`, "Order of the books changes"). It brings the course's invoices and books the way `products` and `quotes` brought theirs: its code as it is, joined to this app through the bridge, so they look and behave like the rest of Accountable.

**Invoices** (the course's `invoices.md`, V1 to V28 and V33 to V38):

- An invoice bills a won deal: lines from the price list, each with a quantity and a price, a Bill to box filled in from the deal's organization and main contact, and the tax from Company settings on the subtotal.
- It's a draft until it's issued. A draft can be changed or deleted; issuing gives it its number (`INV-0001`, with no gaps or repeats), its issue date and its due date (the payment terms later), and fixes everything written on it. A mistake on an issued invoice is put right by voiding it, which keeps its number.
- It shows as Draft, Issued, Part paid, Overdue, Paid or Void, on its chip and on the preview and PDF.
- Each invoice has its page, with a live preview beside the draft's form and Download PDF, in the design, accent color and logo Company settings chose.
- **Payments**: money received against an issued invoice, in full or in part, with a date, an amount, a method and an optional reference, never more than what's owed. A payment entered by mistake is deleted, and recorded again.
- **From a quote**: an accepted quote's Create invoice makes a draft with its lines and Prepared for, once; after that the button opens the invoice, and the two link to each other.
- Under Sales in the top bar, an Invoices section has a table of every invoice with its status and what's owed, and figures above it. A deal's page and an organization's page get an Invoices panel.

**The opening balance** (the course's B23 to B25): the cash the business had at the start of a chosen day, on a Cash panel in Company settings. It's the books' first entry, and the cash flow will count from it in `reports`.

**The books** (the course's `books.md`, J1 to J22, less the reports):

- A fixed chart of twelve accounts. Issuing and voiding an invoice, recording and deleting a payment and saving the opening balance each post a balanced journal entry in the same save, and a change never edits an entry: a reversing one cancels it.
- Under the initials, an Accounting group with the Journal: every entry, newest first, with filters for the account and dates and a search, each linking to its record. Clicking an account opens its ledger: a chart of its balance over the last 12 months and every line with its running balance.
- An invoice and each of its payments show an Accounting panel with the entries they made.
- The four checks the course keeps in `test_books_checks.py` run here too: every entry balances, the books balance, and Receivable equals what the issued invoices say is owed. The fourth, Payable against the unpaid bills, comes with `bills`.

**The bridge, extended:**

- An invoice holds its deal, and an issued one the organization it was billed to, so this app's delete dialog says why they can't be deleted, as it does for a deal with quotes (R97).
- A won deal can still move out of Won on the board or in its form; its invoices stay as they are.
- Every invoice, payment and entry is recorded as whoever made it (R49), and the sample ones as "Sample data".

## Owner's decisions (taken by Claude, on the owner's standing instruction of 2026-12-11 to decide as recommended)

1. **Bills' entries come with `bills`.** The books are built here with the six expense accounts and Payable in the chart, but nothing posts to them until `bills` brings the bills and their postings, with the fourth check.
2. **The reports and the dashboard's Money section come with `reports`.** Profit and loss, the Balance sheet, Aged balances, the cash flow and the Money section all read invoices and bills together, so they come once both are in. The Accounting group has only the Journal until then, rather than four pages saying "coming soon".
3. **The Accounting group sits under the initials**, as in the course, not in the top bar, whose Sales and Purchases menus stay as agreed.
4. **The top bar's search doesn't find invoices**, as with quotes (decision 3 there). The Invoices table has its own search.
5. **A deal with invoices can't be deleted**, as one with quotes can't, and an organization with an issued invoice can't be deleted with "Delete everything" or on its own, since the invoice was billed to it. "Delete only this record" still works for an organization whose deals hold invoices but that wasn't billed.

## Constraints

- The course's code is reused, not rewritten. Changes to it are limited to where it meets this app, and each one is listed in the plan.
- The design stays this app's, in light and dark mode. The invoice's designs are the customer's paper and look the same in both modes, as the quotes' do.
- Invoices follow this app's rules: sign-in on every route (R47), who added and changed it (R49), saves one at a time (R3), the person's own today for dates and Overdue (R56), errors in the API's shape.
- The migration only adds tables and columns, so code from before it still runs (R2), and posts the entries for any record the database already has (none on the team's today, apart from an opening balance nobody has entered yet).
- Amounts are whole cents in BIGINT columns, since `quotes` found an INTEGER on Postgres stops at $21.4M.
- Every new write button ignores a second press, and every copied dialog gives focus back to its opener, as AGENTS.md now asks.
- The sample data includes invoices for won deals, paid, part paid, overdue and draft, with their payments and entries, and links the ones made from accepted sample quotes.

## Not in this change

- Bills, their postings and the fourth check (decision 1).
- Profit and loss, the Balance sheet, Aged balances, the cash flow and the dashboard's Money section (decision 2).
- The Copilot's tools for the books features: a later change, as planned.
- Credit notes, refunds, emailing invoices, payment reminders, online payment, recurring invoices, invoicing part of a quote.
- Entering or editing journal entries by hand, or changing the chart of accounts.

## Success criteria

1. `npm run check` passes, with the course's invoice, payment, quote-to-invoice and books tests running in it.
2. An invoice with three lines adds up exactly, tax included, in the app and on the PDF, and its PDF matches its preview in each design.
3. An issued invoice can't be changed through the page or the API, and invoice numbers have no gaps or repeats, even when two are issued at once.
4. Payments bring an invoice's balance down to zero, it then shows as Paid, and a payment over the balance is refused.
5. An accepted quote makes one draft invoice with its lines, and a second is refused.
6. Every issue, void, payment, deleted payment and opening balance posts exactly the course's entries, and the three checks hold on the sample data and after each kind of change.
7. The Journal, the ledgers and the Accounting panels show the right entries, and the running balance ends at the account's balance.
8. A deal with invoices can't be deleted, and the delete dialog says why.
9. The new screens follow this app's design in both modes, line up with the top bar, and every existing screen looks as it did, apart from the new panels and menu items.
