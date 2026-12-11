# Bills

Part of the [Accountable spec](../spec.md). The bills the business receives from its suppliers: their fields, paid and unpaid, the Bills section, the bill's page and form, an organization's Bills panel, and what bills post to the books.

The code comes from the course's own line of the app (`week2day4-end`, where these requirements were E1 to E19, E25 and E26), brought in as it is and joined to this app where they meet (see [API](api.md), "Where the books code meets this app"). Its comments still cite the course's numbers:

| Course                | Here |
| --------------------- | ---- |
| E1, E2                | R133 |
| E3                    | R134 |
| E4, E5, E6, E7        | R135 |
| E8, E9, E10, E11, E12 | R136 |
| E13, E14, E15         | R137 |
| E16, E17              | R138 |
| E18, E26              | R139 |
| E19                   | R140 |
| E25                   | R141 |

The course's E20 to E24, bills' side of the dashboard's Money section, come with `reports`.

## Requirements

### Bills and their fields

- **R133** Bills records the bills the business receives from its suppliers, so the team can see what it owes, when each bill is due and what it spends. It's the one section under **Purchases** in the top bar, after Sales (R74), at `/bills`, and each bill has its own page at `/bills/7`. Each bill has a supplier, the supplier's own bill number, a bill date, a due date, an amount before tax, the tax, a category and notes, and is unpaid or paid.
  - A bill's supplier is an organization, so an organization can be a customer, a supplier or both. Any organization can be picked, and nothing marks one as a supplier: an organization is a supplier because it has bills. The supplier is required, with "Choose a supplier", and once set it can be changed but not cleared.
  - A bill holds its supplier, so an organization with bills can't be deleted, by any choice, as one billed by an issued invoice can't (R113): its delete dialog says "Kingsgate Properties has 12 bills, so it can't be deleted." with only Close.
- **R134** The bill number is required, with "Enter the bill number", and is kept as typed, up to 50 characters, with spaces at either end dropped. The same supplier can't have two bills with the same number, ignoring case in any language, the way product names are compared (R68), so "INV-0042" can't be added beside "inv-0042" from the same supplier; two suppliers can each have one. The page, the API and the database refuse a number the supplier already has, with "This supplier already has a bill with this number" beside it, so two saves at once can't both get through. Moving a bill to another supplier checks its number against that supplier's bills. A longer number gets "Keep the bill number to 50 characters or fewer".
- **R135** Amounts are in US dollars and cents, kept and sent as whole cents, as a product's price is (R69).
  - The amount before tax and the tax are each from $0.00 to $1,000,000,000,000.00, read as a price is typed, with "Enter an amount in dollars and cents, such as 49.50". The tax is entered as it appears on the bill, because a supplier's tax can differ from ours, so it's never worked out from the company's tax rate. Left blank, it's $0.00. A bill's total is the amount plus the tax, worked out by the backend for every reply and never taken from what the browser sends. Bills' amounts always show their cents, such as `$1,240.00`.
  - The bill date and the due date are required, with "Choose a bill date" and "Choose a due date". The due date can't be before the bill date: "The due date can't be before the bill date". In the Add form, the bill date starts as today and the due date as 30 days after it, and the due date follows the bill date until it's changed by hand. The 30 days are fixed, not the company's payment terms, which are what our customers get. A bill added through the API without a due date gets one 30 days after its bill date.
  - The category is required, from a fixed list, in this order: Software, Contractors, Travel, Office, Marketing and Other, with no default: "Choose a category". Each category has its own color, shown as a round swatch beside its name wherever the category shows, so the color never carries the meaning alone.
  - Notes are optional and can run to several lines.

### Paid, unpaid and overdue

- **R136** A bill is unpaid until it's marked paid, and a paid bill keeps the date it was paid. An unpaid bill is overdue once its due date is before the person's today (R56), so a bill due today isn't overdue yet, as with late deals. Overdue is worked out, never saved.
  - **Mark paid**, on each unpaid bill's row and page, opens a small dialog that asks for the date it was paid, with today filled in. It can't be in the future, "The paid date can't be in the future", or before the bill date, "The paid date can't be before the bill date". It shows "Bill marked paid." and happens once, however quickly its button is pressed.
  - **Mark unpaid**, on each paid bill's row and page, clears the paid date without asking, and shows "Bill marked unpaid." with an Undo that marks it paid again on the date it had, for 10 seconds. One that fails says so and leaves the bill as it was.
  - The form has a Paid on box too, blank while the bill is unpaid, so a bill already paid can be added in one go and a paid date corrected, with the same checks; clearing it marks the bill unpaid.
  - Each bill records who added it and who last changed it (R49), and marking it paid or unpaid counts as a change.

### The Bills section

- **R137** The Bills table is the books' table, like Invoices' (R114): search, sort and page stay in the address, and it works in the browser. Its columns are Supplier, Bill number, Category, Bill date, Due date, Total and Status, with Mark paid or Mark unpaid on each row beside Edit and Delete. The status is a chip: Unpaid, Overdue in its place once the bill is overdue, or Paid. Search matches the supplier, the bill number and the category. Total sorts by amount, Category in the list's order, and Status as Overdue, Unpaid, Paid.
  - A status filter beside the search box offers All, Unpaid, Overdue and Paid, each with a count, kept in the address as `status`: none means Unpaid, then `all`, `overdue` or `paid`. Unpaid includes the overdue bills. The section opens on Unpaid, sorted by due date, earliest first. Under Unpaid, Mark paid takes the row out of the table, and under Paid, Mark unpaid does; focus then moves to the table's search box. Under All, the row stays, and focus stays on its button, which now reads the other way.
  - With no bills at all, the table invites the first one. With bills but none under the filter, it says so, such as "No unpaid bills.", with a button that shows All. A search with no matches says so, such as "No unpaid bills match "acme".", and offers to clear the search, and says how many match under All when any do.

### Adding, editing and deleting

- **R138** Add and Edit open the same form in a dialog. The supplier picker can be searched but can't add an organization on the spot: with no match it says "No organizations match.", and a new supplier is added in Organizations first. The form shows the total as the amount and the tax are typed. Add bill on an organization's page fills in the supplier. The checks apply to the bill as it would be after the save, so a paid date is checked against a bill date changed in the same save. Save bill saves once, however quickly it's pressed.
  - Delete asks first, naming the bill and its supplier: "Delete bill INV-0042 from Northwind Software? This can't be undone." Nothing else is deleted with it. After a delete from the bill's page, the app returns to Bills.

### The bill page

- **R139** A bill's page shows its bill number, its supplier as a link to the organization, its status chip, its total, the amount before tax and the tax, its category, its bill date, due date and paid date, its notes, and who added it and last changed it, as R49's line does. It has Edit, Mark paid or Mark unpaid, and Delete. There's no timeline. An address that couldn't be a bill, or names one that doesn't exist, says "This bill doesn't exist" with a link back to Bills.
  - It has an Accounting panel with the entries it made, its own and its paid entries, with the reversals and the entries that replaced them, oldest first, read when the page opens and again after Edit, Mark paid or Mark unpaid (R131).

### An organization's bills

- **R140** An organization's page has a Bills panel, after its Invoices panel (R113), listing every bill from it: unpaid ones first, earliest due first, then paid ones, newest bill date first. Each shows its bill number, which opens the bill's page, its due date, its total and its status chip. When any is unpaid, a line under the heading says how much, such as "$4,200.00 unpaid, $1,100.00 of it overdue", exact to the cent however large it gets. The panel has Add bill, which fills in the organization as the supplier. With no bills, it says "No bills from this organization." Bills aren't tied to deals, so a deal's page has no Bills panel.

### The books

- **R141** Bills post to the books (R122, R123), each inside the save that causes it (R124). A bill debits the expense account for its category with its total, tax included, and credits Payable, dated its bill date. Marking it paid, or adding or saving it with a paid date, debits Payable and credits Cash, dated the date it was paid. Marking it unpaid reverses the paid entry, and the Undo posts a new one on the date it had. Changing the amount, tax, category or bill date reverses the bill's entry and posts a new one, and does the same for its paid entry when the total or the paid date changed. Deleting a bill reverses its entries. A save that changes none of those, such as its notes, due date, bill number or supplier, posts nothing. So Payable always equals what the unpaid bills total (R126).

## Screens

- **Bills table.** Laid out like Invoices': the page title with Add bill at the right, then the search box with the status filter after it, then the table on a panel. Bill numbers, dates and totals are in JetBrains Mono, and totals carry their cents. A category shows its 10px round swatch, then its name in ink. Edit, Mark paid or Mark unpaid, and Delete are icon buttons at the end of each row, labelled with the button's words and the row's name, such as "Mark paid bill INV-0042 from Northwind Software", since bill numbers repeat across suppliers. An overdue row is marked by its Overdue chip alone.
- **Status chips.** Fully round: Unpaid in Cerulean Deep with white text, Overdue in Raspberry Deep with white text, as Late is, and Paid in Sea Green with Midnight text, as an invoice's are.
- **Bill page.** The title is "Bill INV-0042", with the status chip after it and Edit, Mark paid or Mark unpaid, and Delete at the right. Under the title, "From Northwind Software" names the supplier, as a link. The left column holds the details panel: the total at the headline figure size, then the amount before tax and the tax, the category with its swatch, the bill date, the due date and the paid date, or "Not paid yet" in muted ink, and R49's line at its foot. The right column holds the notes on a panel of their own, or "No notes." in muted ink, then the Accounting panel.
- **Bill form.** A dialog like the other forms: Supplier, Bill number, Category, then Bill date and Due date side by side, then Amount and Tax side by side, each with `$` at its start and mono figures. Under them, "Total $1,364.00", or "Total" alone until the amount can be read. Then Paid on, with the hint "Leave blank if it isn't paid yet.", and Notes. The button reads Save bill.
- **Mark paid dialog.** A small dialog titled "Mark bill INV-0042 paid", with a Paid on date box holding today, and Mark paid and Cancel. A blank date gets "Choose a paid date". Once it closes, focus goes back to the button that opened it, or to the table's search box if that row has left the table.
- **An organization's Bills panel.** A short linked list, as the page's other panels are, after its Invoices panel: the bill number as a link, the due date and the total in JetBrains Mono, and the status chip at the end, with the unpaid line under the heading in muted ink and Add bill at its right.
- The screens come from the course's code and use Tailwind's classes on this app's tokens (see [design](design.md)), and line up with the top bar.

## Known limits

- The Bills table loads every bill and works in the browser, as Invoices' does, so it suits a few thousand bills, not the R42 volumes.
- No purchase orders, receipts, approving bills, paying part of a bill, recurring bills or attaching a scan.
- The bill form's supplier picker reads every organization, page after page, before it opens, as the deal pickers read their deals, so it suits hundreds or a few thousand organizations.
- Bills aren't in the top bar's search; the Bills table has its own.
- What we owe, the bills due in the next 30 days and spending by category aren't on the dashboard yet: they come with `reports`.
- The Copilot doesn't know about bills yet.
