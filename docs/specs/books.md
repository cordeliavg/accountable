# The books

Part of the [Accountable spec](../spec.md). The double-entry books Accountable keeps in the background: the accounts, the journal entries that invoices, payments and the opening balance post, how they're read, the Journal, the ledgers and the Accounting panels.

The code comes from the course's own line of the app (`week2day4-end`, where these requirements were J1 to J22), brought in as it is and joined to this app where they meet (see [API](api.md), "Where the books code meets this app"). Its comments still cite the course's numbers:

| Course        | Here |
| ------------- | ---- |
| J1, J2        | R120 |
| J3, J4        | R121 |
| J5            | R122 |
| J6            | R123 |
| J7, J8        | R124 |
| J9, J10       | R125 |
| J11           | R126 |
| J12, J14      | R127 |
| J15, J16      | R128 |
| J17           | R129 |
| J18           | R130 |
| J19           | R131 |
| J20, J21, J22 | R132 |

The course's J13, the books' Cash against the dashboard's cash flow, is in [cash flow](cash-flow.md) (R157). Bills' own rules for posting are in [bills](bills.md) (R141).

## Requirements

### Accounts

- **R120** The chart of accounts is fixed. It has twelve accounts, in this order, each with a type: assets are what the business owns, liabilities what it owes. The chart is kept in the code, not the database, and nothing in the app adds, renames or removes an account.

  | Account                                                 | Key                                  | Type      | What it holds                                                                                    |
  | ------------------------------------------------------- | ------------------------------------ | --------- | ------------------------------------------------------------------------------------------------ |
  | Cash                                                    | `cash`                               | Asset     | The money the business has: the opening balance, plus the payments received, less the bills paid |
  | Receivable                                              | `receivable`                         | Asset     | What customers still owe on issued invoices                                                      |
  | Payable                                                 | `payable`                            | Liability | What the business still owes on unpaid bills                                                     |
  | Tax payable                                             | `tax_payable`                        | Liability | The sales tax charged on issued invoices                                                         |
  | Owner's equity                                          | `owners_equity`                      | Equity    | What the owner put in: the opening balance                                                       |
  | Revenue                                                 | `revenue`                            | Revenue   | What issued invoices charged before tax                                                          |
  | Software, Contractors, Travel, Office, Marketing, Other | `expense_software` … `expense_other` | Expense   | What the bills cost, tax included, one account for each bill category                            |
  - An account's balance is its debits less its credits for an asset or an expense, and its credits less its debits for a liability, equity or revenue, so a balance is above zero when the account is on its usual side. It's below zero when the account has gone the other way, such as Cash when the business is overdrawn, and it shows with a minus sign.

### Entries

- **R121** A journal entry is a dated set of lines. Each line debits or credits one account by an amount in whole cents, more than 0. Every entry balances: its debits add up to its credits, to the cent. The backend refuses to write one that doesn't, so no save can leave unbalanced books. A line whose amount would be 0, such as the tax on an invoice with no tax, is left out, and an event with no money in it, such as an opening balance of $0.00, posts no entry at all.
  - Each entry records the day it's dated, what kind of record it's for and that record's id (its source), what kind of event it was, a description, its document number, the page that opens the record, who made the change, and when. The description is a line of plain words written when the entry is posted and never worked out again. The document number is the number the person knows the record by: an invoice's number, a payment's invoice's number, a bill's own bill number, and none for the opening balance.

    | Event                     | Description                       |
    | ------------------------- | --------------------------------- |
    | `invoice_issued`          | Invoice INV-0007 issued           |
    | `payment_recorded`        | Payment received on INV-0007      |
    | `bill_added`              | Bill 4417 from Northwind Software |
    | `bill_paid`               | Bill 4417 paid                    |
    | `opening_balance_set`     | Opening balance set               |
    | `invoice_voided`          | Invoice INV-0007 voided           |
    | `payment_deleted`         | Payment deleted from INV-0007     |
    | `bill_changed`            | Bill 4417 changed                 |
    | `bill_unpaid`             | Bill 4417 marked unpaid           |
    | `bill_deleted`            | Bill 4417 deleted                 |
    | `opening_balance_changed` | Opening balance changed           |
    | `opening_balance_cleared` | Opening balance cleared           |

  - The kinds are invoice, payment, bill, bill payment (a bill's paid entry, whose source is the bill) and opening balance. A reversing entry also records the entry it reverses, and an entry that has been reversed says by which. The page it opens is the source's own, such as `/invoices/7` or `/bills/12`; a payment's is its invoice's, because payments have no page of their own, and the opening balance's is `/settings`. A source that has since been deleted keeps its address, which then says it doesn't exist.
- **R122** Each event posts exactly these entries, on these dates, with the amounts the record holds, never worked out again:

  | Event                 | Posts                                                                                                                                                      | Dated                |
  | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
  | `invoice_issued`      | Debit Receivable with the invoice's total. Credit Revenue with its subtotal, and Tax payable with its tax (R81)                                            | The issue date       |
  | `payment_recorded`    | Debit Cash and credit Receivable, with the payment's amount                                                                                                | The payment's date   |
  | `bill_added`          | Debit the expense account for the bill's category and credit Payable, with the bill's total, tax included, since Accountable doesn't claim tax back        | The bill date        |
  | `bill_paid`           | Debit Payable and credit Cash, with the bill's total. Posted when a bill is marked paid, or added or saved with a paid date                                | The date it was paid |
  | `opening_balance_set` | Debit Cash and credit Owner's equity, with the opening balance. Below zero, the sides swap, so an overdrawn account debits Owner's equity and credits Cash | Its date             |

  Saving a draft, deleting a draft, sending or accepting a quote and every other change that moves no money post nothing.

- **R123** Entries are never changed or deleted. A change undoes an entry with a reversing entry: the same lines with debits and credits swapped, dated the same as the entry it reverses, so every month's figures still match the records. An entry is reversed at most once, and a change posts a fresh entry rather than reversing a reversal.

  | Event                     | Reverses                                                                                                                                             | Then posts                                                          |
  | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
  | `invoice_voided`          | The invoice's issue entry. An invoice with payments can't be voided (R109), so nothing else is open                                                  | Nothing                                                             |
  | `payment_deleted`         | The payment's entry                                                                                                                                  | Nothing                                                             |
  | `bill_changed`            | The bill's entry, when the amount, tax, category or bill date changed, and its paid entry too, when it's paid and the total or the paid date changed | The new entry or entries, as `bill_added` and `bill_paid` post them |
  | `bill_unpaid`             | The bill's paid entry                                                                                                                                | Nothing                                                             |
  | `bill_deleted`            | The bill's entry, and its paid entry if it's paid                                                                                                    | Nothing                                                             |
  | `opening_balance_changed` | The opening balance's entry, when the amount or the date changes                                                                                     | The new entry                                                       |
  | `opening_balance_cleared` | The opening balance's entry                                                                                                                          | Nothing                                                             |

- **R124** An entry is posted in the same database transaction, under the same write lock (R3), as the change that causes it, so a record never exists without its entry, and an entry never exists without its record. If the entry can't be posted, the change isn't made and the person gets an error, never a half-done save.
  - Each entry says who made the change, taken from the token as every save is (R49), never from the request. For the opening balance that's whoever saved the settings, or whoever last saved them when `npm run seed` posts it again. An entry posted for the sample data has no one recorded, and the Journal shows no who-and-when line for it.

### The records that already exist

- **R125** The books are complete from the first day. The migration that adds them, `0005`, adds the invoices, the payments and the opening balance in the same step, and `0006` adds the bills, so no record that posts exists before the books do, and neither has anything to post. (The course's migration posted the entries of the records already there, which its order of changes needed.)
  - A new database's sample records post theirs as they're made, by the same code every save uses, never written out another way.
  - `npm run seed` resets the books with the records it replaces, and posts the entries for the sample invoices, payments and bills. It keeps the company settings, so it posts the opening balance's entry again from the settings it leaves, and the books still agree with them. These, and the test-only reset, are the only ways entries leave the database.

### The checks

- **R126** Four checks hold on the sample data and after every kind of change in R122 and R123, and they're run in their own file, `backend/tests/test_books_checks.py`:
  1. Every entry balances: its debits equal its credits.
  2. The books as a whole balance: over every entry, the debits equal the credits.
  3. Receivable equals what the issued invoices say is still owed: each issued invoice's total less its payments, void invoices and drafts counting as nothing owed.
  4. Payable equals the total of the unpaid bills, tax included.

  The checks read the books and the records through the database, never through the code that posts, so a mistake in the posting can't hide from them.

### Reading the books

- **R127** The backend answers four questions, each from the entries alone, and none of them is stored. The routes start with `/api/books`:
  - **Balance on a date:** every account's balance on a day, counting every entry dated up to and including it (`GET /api/books/balances`). Without a day, it's today.
  - **Totals by month:** for each month in a range, each account's debits, its credits and its balance at the month's end (`GET /api/books/months`). Without a range, it's the last 12 months.
  - **The entries behind a figure:** the entries in a range of dates that touch an account, or any of several, newest first, each with its lines, its source, the page that opens it and a label naming the record, such as the invoice's number, or nothing if the record has been deleted or has no name (`GET /api/books/entries`). The entries can also be narrowed to those whose description or document number holds some text, ignoring case, and to those a record made, by its kind and id, which is what the Journal's search and the Accounting panels use.
  - **An account's ledger:** every line that touched one account, newest first, each with the account's running balance after it, and the account's balance after its last line (`GET /api/books/accounts/{key}/ledger`). Lines are ordered by their entry's date, then by entry, then by line, and the running balance adds them up from the account's first line in that order, by R120's rule for the account, whichever page is asked for.

  Sums are sent as strings of digits, with a minus sign in front below zero, because a sum of many invoices can pass what a browser holds exactly. A line's own amount is a number.
  - At the R42 volumes, the balances, the totals by month, a page of entries with any filter or search, and a page of a ledger each arrive in under 200ms. A ledger's running balances are worked out in the database in one query over the account's lines, never a read for each line. Posting adds a few writes to a save, never one per line.

### The Accounting pages

- **R128** The user menu (R50) has an Accounting group, between the themes and Company settings, with four links, in this order: Profit and loss, Balance sheet, Journal and Aged balances, opening `/accounting/profit-and-loss` (R164), `/accounting/balance-sheet` (R183), `/accounting/journal` and `/accounting/aged-balances` (R201). `/accounting` alone opens Profit and loss. Any other address under `/accounting` says the page doesn't exist. An account's ledger opens at `/accounting/accounts/cash`, with the account's key after `accounts/`, and has no link in the menu. Like Company settings, an Accounting page keeps the top bar and leaves no section marked as current. A ledger for a key that isn't one of the twelve accounts says "This account doesn't exist" with a link back to the Journal.

### The Journal and the ledgers

Everything here is read only (R123). No page, panel or button adds, changes, reverses or deletes an entry, and the backend has no route that does.

- **R129** The Journal lists every entry in the books, newest first, by date, then the newest posted first, so a reversal comes above the entry it cancels. Each entry shows its date, its description, its document number as a link to the record it came from, a "Reversal" mark on an entry that reverses another and a "Reversed" mark on one that has been, who made it and when, and its lines: each line's account, as a link to the account's ledger, and its amount in a Debit column or a Credit column, never both. Under the lines the entry's totals sit under the two columns, and they're equal. The page has:
  - **a search** for text in an entry's description or document number, ignoring case, anywhere in it, so "inv-00" finds the invoices. It asks the backend once typing pauses for 150ms, and a reply to an older search never replaces a newer one. It takes up to 100 characters;
  - **an account filter**, one of the twelve accounts or "All accounts", which keeps the entries with a line in that account and still shows every line of each;
  - **From and To dates**, both days included, either or both. A From after the To finds nothing and says so;
  - **Clear filters**, shown only while any is set.

  The filters and search combine, and are kept in the page's address (`/accounting/journal?account=cash&from=2026-10-01`), so refresh, back and forward keep them. A filter or search that changes starts the list again from its top. The page says how many entries match, such as "230 entries" or "12 of 230 entries" when filtered.

- **R130** An account's ledger opens by clicking the account's name wherever the app shows one: in the Journal and in an Accounting panel. It shows the account's name and type, its balance, a chart of its balance at the end of each of the last 12 months, and a table of every line that touched it, newest first, each with its date, description, document number as a link to the record, the Debit and Credit columns, and the account's running balance after that line. The newest line's running balance is the account's balance in the books and the figure the header shows. The ledger has no filters. The chart's last month is this month, marked "so far". A month with no entries carries the balance before it. With no line in the account, the ledger says "No entries in this account yet." and the chart is the account at $0.00.
- **R131** Every issued or void invoice, every payment and every bill shows an Accounting panel with exactly the entries it made, oldest first, reversals included, each as in the Journal, with each account linking to its ledger. An invoice's has its issue entry and, if it was voided, the reversal. A payment's has its entry; a deleted payment has no row to show it on, so its reversal is read in the Journal. A bill's has its entries and its paid entries, with the reversals and the entries that replace them when it was changed, unpaid or marked paid again; a bill of $0.00 posts nothing, so its panel says "No entries." A draft invoice has no Accounting panel, because it posts nothing, nor does a quote.
- **R132** The Journal and a ledger load a page of 100 at a time and load the next as the end of the list scrolls into view, with a Load more button after the last row for anyone who can't scroll, which also works from the keyboard, until all are shown. A page already read isn't read again unless the entries change or the day does.
  - A read that fails says so with Try again, and what is already showing stays. A search or filter that finds nothing says "No entries match." with Clear filters. With no entries at all, the Journal says "No entries yet. They appear here as invoices, payments and bills are entered."
  - On a fresh copy with the sample data the Journal, each ledger the sample touches (Cash, Receivable, Payable, Tax payable, Owner's equity, Revenue and each expense account the sample bills use) and every panel on an issued invoice, a payment and a bill are full. Every ledger's newest running balance equals the account's balance in R127, so Receivable's equals what the invoices say is owed and Payable's what the unpaid bills say.

## Screens

- **Entries.** The Journal and the Accounting panels draw an entry the same way, in one component. An entry is a block set apart from the next by space, with no line or border across its top or on one edge. Its heading row holds the date in JetBrains Mono, the description in semibold ink, the document number as a link, and at the right the marks "Reversal" and "Reversed" as quiet chips, never Raspberry, because a reversal is a normal event. In the Journal a row of muted ink under the heading says who made it and when, such as "Ana Ruiz, Oct 30, 2026", and is left out for the sample data. Under it the lines are a table of three columns, Account, Debit and Credit, headed in muted ink, the two money columns the same width, right-aligned, in JetBrains Mono with the currency. A line's other side is empty, not $0.00. The last row is "Total" in semibold with the two totals, under a faint rule in the line color. A reversed entry is not dimmed or struck through, since it still counts.
- **Journal page.** The title "Journal" at the top left, with "230 entries" beside it in muted ink. Under it one toolbar panel: a search box with a search icon and the placeholder "Search description or document", an account select reading "All accounts", From and To dates and, only while a filter is set, "Clear filters". Then one panel holding the entries, 24px apart. After the last loaded entry, "Showing 100 of 230 entries" in muted ink and Load more, a secondary button, while more remain. The first load shows grey placeholder entries in the shapes of real ones.
- **Ledger page.** The title is the account's name, with its type beside it in muted ink, and "All entries", a link back to the Journal, at the right. Under it two panels side by side: the balance, as the headline figure in JetBrains Mono, with "after 87 lines, last on Oct 30, 2026" under it in muted ink; and the chart, a line of the balance at each of the last 12 months' ends in the dashboard's chart style and tooltip, this month's segment dashed and labeled "so far", with a table behind it for screen readers. Below, the lines panel: Date, Description, Document, Debit, Credit and Balance, the money columns right-aligned in JetBrains Mono, the header row sticking to the top while it scrolls.
- **Accounting panels.** On an invoice's page and a bill's page, a panel headed "Accounting" in the page's panel style, at the foot of the left column below the Payments panel on an invoice, and below the notes in the right column on a bill, holding the invoice's entries in the Entries layout, oldest first, with no who-and-when line. With none, "No entries." in muted ink. A payment's is the same, opened by the Accounting button on its row, with no heading. A failed read says so in the panel with Try again, and doesn't take the rest of the page with it.
- **Accounting in the user menu.** Under the themes, "Accounting" is a label in muted ink, in the same style as "Theme", over its four links, with no icons or check marks, each as tall as a theme's row. Choosing it closes the menu and opens the page. The arrow keys, Enter, Space and Escape work as for the rest of the menu.
- The screens come from the course's code and use Tailwind's classes on this app's tokens (see [design](design.md)), and line up with the top bar as every page does.

## Known limits

- The chart of accounts is fixed, and there's no entering, editing or exporting entries by hand.
- No closing a year, tax returns, or claiming back tax.
- No bank accounts of the books' own, bank feeds or reconciling with a bank statement.
- What only Postgres does in the books (the window function for running balances, the case-blind search, the sums as `numeric`) is checked by hand on Supabase before a merge (see [testing](testing.md)).
