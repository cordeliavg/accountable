# Invoices and payments

Part of the [Accountable spec](../spec.md). What the business bills its customers for won deals: invoices and their lines, issuing, voiding, payments, an invoice made from an accepted quote, the invoice page, the Invoices section and the panels on deals and organizations. How an invoice looks and prints is in [company settings and documents](company.md) (R83, R84).

The code comes from the course's own line of the app (`week2day4-end`, where these requirements were V1 to V23 and V33 to V38), brought in as it is and joined to this app where they meet (see [API](api.md), "Where the books code meets this app"). Its comments still cite the course's numbers:

| Course                                                   | Here           |
| -------------------------------------------------------- | -------------- |
| V1, V2                                                   | R102           |
| V3                                                       | R103           |
| V4, V5                                                   | R104           |
| V6                                                       | R105           |
| V7, V8, V9                                               | R106           |
| V10                                                      | R107           |
| V11, V12, V13                                            | R108           |
| V14                                                      | R109           |
| V15, V16                                                 | R110           |
| V17, V18                                                 | R111           |
| V19, and the course's second V33 (the Accounting panels) | R112           |
| V20, V21                                                 | R113           |
| V22, V23                                                 | R114           |
| V24                                                      | R115 (and R83) |
| V25 to V28                                               | R83, R84       |
| V33, V34                                                 | R116           |
| V35                                                      | R117           |
| V36, V37, V38                                            | R118           |

The course's V29 to V32, invoices' side of the dashboard's Money section, come with `reports`, beside bills' side and the cash flow.

## Requirements

### Invoices and their statuses

- **R102** Invoices is where billing happens: what the business has charged its customers for won deals, what they've paid and what they still owe. It's under **Sales** in the top bar, after Quotes and before Products (R74), at `/invoices`, and each invoice has its own page at `/invoices/7`.
  - An invoice is for one deal, and a deal can have several. Only a deal in Won can start a new one, whether from New invoice (R104) or from an accepted quote (R116).
  - A deal that moves out of Won later, on the board or in its form, keeps its invoices, and they carry on as usual: a draft can still be edited and issued, and payments can still be recorded.
- **R103** An invoice is a draft, issued or void, and an issued invoice is paid once nothing is owed on it. Its chip, its mark and the Invoices table show one of six, the first that fits:

  | Shows as  | When                                                                                         |
  | --------- | -------------------------------------------------------------------------------------------- |
  | Draft     | Not issued yet                                                                               |
  | Void      | Voided (R109)                                                                                |
  | Paid      | Issued, and its payments add up to its total                                                 |
  | Overdue   | Issued, money still owed, and today is after its due date, whether or not some of it is paid |
  | Part paid | Issued, some of it paid, and not past its due date                                           |
  | Issued    | Issued, nothing paid, and not past its due date                                              |

  An invoice due today isn't overdue, as a deal due today isn't late. Days late is the number of days from the due date to today, so an invoice due yesterday is 1 day late. The backend works out what each invoice shows as from the person's today (R56), so the page, the table and the panels always agree.

### Drafts

- **R104** New invoice starts a draft. It's on a won deal's Invoices panel (R113), and beside the Invoices section's title, where it first asks for the deal, in a dialog whose picker lists won deals only, saying "Choose a won deal" if none is chosen. If the deals can't be read, the dialog closes and says so. The draft opens straight away on its own page, with no lines and its Bill to filled in.
  - The **Bill to** box says who the invoice is for. A new draft fills it from the deal: the organization's name, then "Attn:" and the main contact's name, then the contact's email, each on its own line, leaving out any that's blank. Organizations have no address in Accountable, so the address is typed here. It can be edited until the invoice is issued. Spaces and line breaks at its ends are dropped, and the rest is kept exactly as typed.
- **R105** Add line picks a product from a searchable list of active products (R72). The line takes the product's name, unit price and description as they are at that moment, with a quantity of 1. Its name stays as it was taken, even if the product is renamed or archived later, and its price stays unless it's changed on the line. A product archived before the line is first saved can't start one, and the line says "Choose an active product". A line's description, quantity and unit price can be changed, and a line can be removed. Lines keep the order they were added in.
- **R106** A line's amount, the subtotal, the tax and the total follow R81, at the tax label and rate in Company settings as they are now, so a draft follows the settings until it's issued. The figures on the page change as the person types. Elsewhere, in the Invoices table and on the panels, a draft's figures come from the backend, from its lines as last saved.
  - Save draft saves the Bill to and the lines together, once however quickly it's pressed, and says "Draft saved." Anything typed while the save is on its way stays, still to be saved, and a line the save added takes the id the backend gave it. If it fails, the page keeps what was typed and says so. Leaving the page with changes not yet saved asks first: "Leave without saving? Your changes to this draft will be lost.", with Leave and Stay.
  - Delete draft asks first: "Delete this draft? It has no number yet, so nothing is skipped. This can't be undone." Only a draft can be deleted.

    | Field       | Rule                                                                                                      | Message beside the field                                                                                                                                                   |
    | ----------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
    | Bill to     | Required to issue. Up to 6 lines and 500 characters                                                       | Enter who the invoice is for. Keep the Bill to to 6 lines and 500 characters                                                                                               |
    | Description | Optional. Up to 1,000 characters, over several lines                                                      | Keep the description to 1,000 characters or fewer                                                                                                                          |
    | Quantity    | A whole number from 1 to 1,000,000 (R81)                                                                  | Enter a whole number from 1 to 1,000,000                                                                                                                                   |
    | Unit price  | $0.00 to $1 trillion, typed as a product's price is (R69)                                                 | Enter a price in dollars and cents, such as 49.50                                                                                                                          |
    | Lines       | Up to 100, and at least one to issue                                                                      | Add a line before issuing. An invoice can have up to 100 lines                                                                                                             |
    | Subtotal    | At most $1 trillion (R81)                                                                                 | Keep the subtotal to $1 trillion or less                                                                                                                                   |
    | Characters  | The Bill to, each description and each line's name use only characters the invoice's fonts can draw (R83) | Invoices can't show "漢". Take it out to save. A line's name, which can't be edited, says: Invoices can't show "漢". Remove this line, rename the product and add it again |

  - The backend checks every value, whatever sends it, and works out every amount itself from the quantities, the unit prices and the tax rate; a line's amount, a subtotal, a tax or a total sent in a request is ignored. It checks each value as it will be saved, so a Bill to filled in from the deal, or a description taken from a product, is held to the limits above as one typed is. A character the fonts can't draw is named once in the message, and one that can't be seen is named as "a tab", "an unusual space" or "an invisible character". The page checks before it sends, and the backend checks again on every save.

### Issuing

- **R107** Issue invoice saves the draft and issues it in one step, after asking "Issue this invoice? Once it's issued, it can't be changed." It's refused, with the reason beside the field or at the top of the form:
  - while a field breaks a rule in R106, or the draft has no lines;
  - while its total is $0.00: "The total must be more than $0.00 to issue.";
  - while its deal has no organization: "This deal has no organization. Choose one on the deal before issuing.";
  - while no company name is saved: "Enter the company's name in Company settings before issuing." (R79);
  - while any of the company's details that issuing copies (its name, address, email, phone or tax label) has a character the invoice's fonts can't draw, naming the field and the character, such as "The address in Company settings has "漢", which invoices can't show. Change it there before issuing." Company settings themselves take any characters, so this is the one place they're checked.
- **R108** Issuing gives the invoice:
  - **its number**, as R80 says: the invoice prefix as the settings have it at that moment, then the next in the invoices' count, such as INV-0042. Only issuing takes a number, a draft never has one, and only a draft can be deleted, so the numbers have no gaps. Two invoices issued at the same moment get different numbers, one after the other;
  - **its dates**: today as its issue date, and as its due date the issue date plus the payment terms in Company settings;
  - **its organization**: the deal's organization at that moment. The invoice belongs to it from then on: it stays on that organization's page and holds it (R113), even if the deal's organization changes later;
  - **a copy of everything written on it**, which never changes after: the company's name, address, email and phone, the Bill to, the lines, the tax label and rate, and the figures. A later change in Company settings, or to a product, leaves an issued invoice as it was.

  An issued invoice never changes. Its page has no way to edit it, and the API refuses any change to it, or its deletion, with a 409: "This invoice has been issued, so it can't be changed." So does a save of a draft that a teammate has issued in the meantime, and the page then shows the invoice as issued. Recording or deleting a payment changes only what's owed and what it shows as, and voiding only its status. How an invoice looks, its design, accent color and logo, isn't copied: it follows Company settings as they are when the preview is drawn or the PDF is made (R82), so a new logo shows on every invoice, old ones included.

### Voiding

- **R109** Void invoice puts right a mistake in an issued invoice. It asks first: "Void INV-0042? It keeps its number and is marked VOID. This can't be undone." A void invoice keeps its number and everything on it, and nothing is owed on it. An invoice with payments can't be voided: Void isn't offered, and the API refuses with a 409, "This invoice has payments, so it can't be voided." A draft is deleted rather than voided, and the API refuses to void one with "A draft is deleted rather than voided.", or a void invoice with "This invoice is already void." To bill again, start a new invoice on the deal.

### Payments

- **R110** Record payment adds a payment to an issued invoice with money owed. The form opens with the date as today, the amount as what's still owed, and the method as Bank transfer.

  | Field     | Rule                                                                                                                                                            | Message beside the field                                                                                                   |
  | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
  | Date      | Required. Not after today, and not before the issue date                                                                                                        | Enter the date it was paid. A payment can't be dated in the future. A payment can't be dated before the invoice was issued |
  | Amount    | Required. More than $0.00 and no more than what's still owed, typed as a price is. That can be up to $2 trillion, a $1 trillion subtotal with tax at 100% (R81) | Enter an amount more than $0.00. That's more than the $1,250.00 still owed                                                 |
  | Method    | Bank transfer, Card, Check, Cash or Other                                                                                                                       | Choose how it was paid                                                                                                     |
  | Reference | Optional. Up to 100 characters, such as a check number                                                                                                          | Keep the reference to 100 characters or fewer                                                                              |

  The backend checks the amount against what's owed inside the payment's own save, under the write lock (R3), so two payments recorded at the same moment can never add up to more than the total. A payment that brings what's owed to zero makes the invoice Paid. A draft or a void invoice can't take a payment. Record payment saves once, however quickly it's pressed.

- **R111** A payment entered by mistake can be deleted, after asking: "Delete this payment of $500.00? What's owed goes back up to $1,250.00." A paid invoice then shows as part paid, issued or overdue again (R103). A payment can't be edited: delete it and record it again.
  - Each payment shows who recorded it, such as "Recorded by Ana Ruiz", with the name as R49 gives it and no date, as R49's lines have none: the payment's date is in its row. A sample payment has no such line. The backend takes the person from the token, as for every save (R49).

### The invoice page

- **R112** A draft's page has the draft's form beside a live preview of the invoice, exactly as the customer will see it, which follows every keystroke.
  - An issued invoice's page has the same preview beside its details: what it shows as, its total, what's paid and what's owed, a bar of how much is paid and what's still owed, its due date and, once overdue, how many days late, its payments, and Download PDF, Record payment and Void.
  - A draft shows who added it and last changed it, as R49's line does. An issued invoice shows who added it and who issued it, such as "Issued by Ana Ruiz", and a void one who voided it, each with no date, as R49's lines have none: the issue date is in the details above. A sample invoice has no such lines.
  - An issued or void invoice's page has an Accounting panel with the entries it made: its issue and, if voided, the reversal (R131). Each payment's row has an Accounting button that opens that payment's entries under the row. A draft's page has no panel.
  - An address that couldn't be an invoice, or names one that doesn't exist, says "This invoice doesn't exist." with a link back to Invoices, as the record pages do.

### On deals and organizations

- **R113** A deal's page has an Invoices panel, after its Quotes panel (R101), listing its invoices, newest first, each with its number, or "Draft", its chip, its total and what's owed, and each opening the invoice. On a won deal it has New invoice. With none, it says "No invoices yet.", or on a deal that isn't won, "A deal can be invoiced once it's won."
  - An organization's page has an Invoices panel the same way, with each invoice's deal and no New invoice. It lists the invoices issued to the organization, and the drafts on its deals.
  - Every invoice holds its deal, drafts included, and an issued one holds the organization it was issued to, so neither can be deleted while it has invoices, as a deal with quotes can't (R34, R97): "This deal has 2 invoices, so it can't be deleted."

### The Invoices section

- **R114** The Invoices table is the books' table, like Products' and Quotes' (R70, R100): search, sort and page stay in the address, and it works in the browser. It has a filter by what each invoice shows as: All, Draft, Issued, Part paid, Overdue, Paid and Void, each with its count.
  - Its columns are Number, Organization, Deal, Status, Issued, Due, Total and Owed, sorted by Issued, newest first, to start with, so drafts come last. Number sorts in the order the invoices were issued, by the count each number took (R80), whatever the prefix, and Status in the order of the filter.
  - Search matches the number, the organization, the deal and the Bill to. A draft shows "Draft" in muted ink in place of its number, and its deal's organization. There's no Edit or Delete on a row, since only a draft can change, and that happens on its page.
  - With no invoices at all, the table says "No invoices yet. Start one from a won deal." with New invoice.

### The PDF

- **R115** Download PDF, on an issued invoice's page, paid and void ones included, saves the invoice as a PDF named after its number, such as `INV-0042.pdf`, made at that moment in the design, accent color and logo Company settings have then, laid out as R83 says and looking like the preview. A draft has no PDF, and the API refuses one with a 409: "A draft has no PDF. Issue it first." A paid, overdue or void invoice carries its mark (R84), and once anything is paid, the totals add Paid and Balance due under the total.

### From a quote

- **R116** An accepted quote makes its invoice with Create invoice, on the quote's page. It starts a draft on the quote's deal, as New invoice does, and opens it with "Invoice created from QT-0004." A quote makes one invoice only. The deal has to be won, as R102 says for any invoice, so if the deal has since moved out of Won, Create invoice is refused with "This deal is no longer won. Move it back to Won to invoice QT-0004." In every other way the invoice is an ordinary draft. The draft is made from the quote as saved:
  - **its lines** are the quote's, in the same order, each with the product, name, description, quantity and unit price it has on the quote, to the cent, whatever the price list says now;
  - **its Bill to** is the quote's Prepared for, as fixed when the quote was sent (R90), set out as R104 sets out a new draft's;
  - **its figures** are worked out as on every draft (R106), at the tax in Company settings now, never the quote's.
- **R117** A draft made from a quote says when the tax rate has changed since the quote. Under the title, in a notice: "QT-0004 was priced with Sales tax at 8.875%. Company settings now say 10%, so this draft's tax is worked out at 10%." It shows while the two rates differ, and not once the invoice is issued. A change of the label alone gives no notice. The rates are compared as the thousandths of a percent they're saved in.
- **R118** The quote and its invoice link to each other. An invoice made from a quote says "From quote QT-0004", with a link, on its page, draft, issued or void. The quote's page shows "Invoice INV-0042", or "Draft invoice" while it has no number, with a link, and its Create invoice button becomes Open invoice.
  - Voiding the invoice doesn't free the quote: Open invoice still opens the void one, since a mistake is put right by a new invoice on the deal. Deleting the draft does free it, and the quote gets Create invoice back.
  - A quote makes one invoice, and the database makes sure of it too, so two Create invoice clicks at the same moment make one invoice and the other is refused. The API refuses Create invoice with a 409: "QT-0004 hasn't been accepted, so it can't be invoiced." for a draft, sent or declined quote; "QT-0004 already has an invoice, INV-0042." (or "a draft invoice") for one that has; and R116's words for a deal that isn't won. A quote that doesn't exist gets a 404. When the page's click is refused because the quote already has an invoice, it reads the quote's invoice again and shows Open invoice, with the message.
  - The draft copies the quote even where that breaks a rule a typed draft keeps (R106), such as a description over 1,000 characters or a character the fonts lack. Its page then shows each field's message at once, and Save draft and Issue invoice are refused until it's put right, so a quote is never left with no way to its invoice.

## Screens

- **Invoices table.** Laid out like Quotes': the page title with New invoice at the right, then the search box with the status filter after it, then the table on a panel. Numbers, dates and money are in JetBrains Mono, and money carries its cents. Status is a chip. Owed on a paid or void invoice shows $0.00 in muted ink.
- **Status chips.** Fully round, in the course's tones: Draft quiet; Void in the Archived chip's tone; Issued in Cerulean Deep with white text, as Sent is; Part paid in Marigold; Paid in Sea Green with Midnight text; Overdue in Raspberry Deep with white text, as Late is.
- **Invoice page.** The title is the number in JetBrains Mono, or "Draft invoice" for a draft, with its chip after it and its buttons at the right. An invoice made from a quote has "From quote QT-0004" under the title, as a link. Below, two columns: a left one, 480px wide, and the preview on the right, its pages one under another with 24px between, white paper in dark mode too.
  - **A draft:** R117's notice under the title when it applies. The left column holds a Bill to panel, with the box six lines tall, then a Lines panel: each line a card with its name in semibold and a remove button labeled "Remove Pro license", then its Description, two lines tall, and Quantity and Unit price side by side, with its amount at the right in JetBrains Mono. Add line comes after the lines, as a secondary button opening the product picker. Under it the subtotal, tax and total, right-aligned. The title's buttons are Delete draft, Save draft, and Issue invoice, the main button.
  - **An issued invoice:** the left column holds a details panel, with the total at the headline figure size, the bar, and under it "$750.00 paid" and "$500.00 owed", then the issue and due dates, with an Overdue chip and "12 days late" once it's late, and R112's lines at the foot in muted ink. The bar is 8px tall and fully round: the paid part in Sea Green, and the owed part in the line color, or in Raspberry once it's overdue. Below comes a Payments panel, with Record payment at its top and each payment as a row: its date, amount, method and reference, then who recorded it in muted ink, a delete button labeled "Delete payment of $500.00", and an "Accounting" text button that opens its entries under the row and reads "Hide accounting" while open. Then the Accounting panel. The title's buttons are Void, a secondary button, while it has no payments, and Download PDF, the main button.
  - Record payment opens a dialog like the other forms, with Date, Amount (with `$` at its start), Method as a select, and Reference. Its button reads Record payment.
- **Invoices panels.** Short linked lists, as the deal's and organization's other panels are, after the Quotes panel: each invoice's number in JetBrains Mono, or "Draft" in muted ink, its chip, its total at the right and what's owed under it in muted ink. On an organization's page the deal's name sits under the number.
- The screens come from the course's code and use Tailwind's classes on this app's tokens, like Quotes (see [design](design.md)). Every dialog gives focus back to the button that opened it, and every button that writes saves once however quickly it's pressed.

## Known limits

- The Invoices table loads every invoice and works in the browser, as Quotes' does, so it suits hundreds or a few thousand invoices, not the R42 volumes.
- The New invoice dialog's deal picker loads every won deal, page after page, and finds them in the browser.
- No credit notes or refunds: a mistake on an issued invoice is put right by voiding it, which needs its payments deleted first.
- No emailing, payment reminders, online payment or recurring invoices: an invoice reaches the customer as a downloaded PDF.
- No invoicing part of a quote, a deposit, or one invoice for several quotes.
- Invoices aren't in the top bar's search; the Invoices table has its own.
- What customers owe and the payments by month aren't on the dashboard yet: they come with `reports`.
- The Copilot doesn't know about invoices yet.
