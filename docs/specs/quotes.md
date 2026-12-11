# Quotes

Part of the [Accountable spec](../spec.md). The prices offered to a customer on a deal: their lines, tax, statuses, sending, accepting, their document and PDF, the Quotes section and the panels on deals and organizations.

The code comes from the course's own line of the app (`week2day4-end`, where these requirements were Q5 to Q37), brought in as it is and joined to this app where they meet (see [API](api.md), "Where the books code meets this app"). Its comments still cite the course's numbers:

| Course             | Here          |
| ------------------ | ------------- |
| Q5, Q6, Q7         | R86           |
| Q8, Q9, Q10        | R87           |
| Q11, Q12, Q13, Q14 | R88           |
| Q15, Q16, Q17      | R89           |
| Q18                | R90           |
| Q19                | R91           |
| Q20                | R92           |
| Q21                | R93           |
| Q22, Q23           | R94           |
| Q24                | R95           |
| Q25                | R96           |
| Q26, Q27           | R97           |
| Q28, Q29           | R98           |
| Q30, Q31, Q32      | R99 (and R83) |
| Q33, Q34, Q35      | R100          |
| Q36, Q37           | R101          |

The course's Q38, Create invoice on an accepted quote, comes with invoices.

## Requirements

### Quotes and their statuses

- **R86** A quote holds the prices offered to a customer on one deal: lines from the price list (R67), each with a quantity and a price, added up, with the tax from the company settings (R75). Quotes is under **Sales** in the top bar, before Products (R74), at `/quotes`. Each quote has its own page, and the pages of deals and organizations list their quotes (R101).
  - A quote is a draft, sent, accepted or declined. Statuses only move forward, so a mistake is fixed by copying the quote (R96), and nothing moves a quote back.

    | Status             | Can become           | By                                |
    | ------------------ | -------------------- | --------------------------------- |
    | Draft              | Sent or declined     | Mark as sent (R92), Decline (R95) |
    | Sent               | Accepted or declined | Accept (R94), Decline (R95)       |
    | Accepted, Declined | Nothing              |                                   |

  - A sent quote shows as **Expired** from the day after its valid-until date, everywhere a status shows: its page, the Quotes table, the figures above it and the panels. On the valid-until date itself it's still Sent, as a deal due today isn't late (R10). Expired is worked out from the person's today (R56) and never saved, so an expired quote can still be accepted or declined: the team decides whether to honor a late yes.

### Adding a quote

- **R87** New quote, on an open deal's Quotes panel or beside the Quotes section's title, opens the page for a new draft. From the Quotes section it first asks which deal, in a dialog with a searchable picker of open deals only. If the deals can't be read, the dialog closes and says so. A closed deal's panel has no New quote, and says "Quotes can be added while the deal is open."
  - Nothing is saved, and no number is taken, until Save quote. Leaving the page before then drops the new draft. The first save takes the quote's number (R80) and sets the quote's date to today. Its valid-until date starts 30 days after that, and can be changed while it's a draft. It can't be before the quote's date, with "Choose a date on or after the quote's date" beside it, and sending needs it to be today or later (R92).
  - A quote can be added or copied (R96) only while its deal is open. A deal that closes some other way, such as being dragged to Lost, keeps its quotes as they are, and they can still be declined.

### Lines

- **R88** Add product opens a searchable list of the active products, each with its unit price (R69), and adds the one chosen as a new line at the end, with the product's name, description and unit price, and a quantity of 1.
  - Archived products aren't in the list, and the backend refuses a new line for one with "This product is archived. Choose another.", shown under the line's name. A product can be on more than one line. If the price list can't be read, the list says "Couldn't load this." with Try again, and the lines stay as they are.
  - While the quote is a draft, a line's description, quantity and unit price can be changed, and a line can be removed. Its name stays the product's. Lines keep the order they were added in.
  - A line keeps the product's name as it was when the line was added, and the description and price it has on the quote, so a later change to the product, or archiving it, never changes a quote. The backend takes a new line's name from the product, never from the request.

    | Field       | Rule                                                                                       | Message beside the field                          |
    | ----------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------- |
    | Description | Optional, over as many lines as it needs. Starts as the product's description              |                                                   |
    | Quantity    | Required. A whole number from 1 to 1,000,000, with commas allowed when typed (R81)         | Enter a whole number from 1 to 1,000,000          |
    | Unit price  | Required. Dollars and cents from $0.00 to $1 trillion, typed as a product's price is (R69) | Enter a price in dollars and cents, such as 49.50 |

  - A quote has at most 100 lines, with "Keep the quote to 100 lines or fewer", and a subtotal of at most $1 trillion, with "Keep the subtotal to $1 trillion or less" (R81). The page checks both before it saves, and so does the backend.

### Amounts and tax

- **R89** A quote adds up as R81 says. Every amount shows with its cents, as in `$1,250.00`. The page works them out as the person types, for the form and the preview. The backend works out what it saves from the lines, and never takes an amount from the request.
  - A quote's value is its subtotal, before tax, as a deal's value is. The figures above the Quotes table and the panels show values. The Quotes table and the quote itself show the total with tax too.
  - A draft's tax follows the company settings, so changing the tax label or rate there changes every draft's tax and total. Sending a quote, or declining a draft, fixes the label and rate on it as they are at that moment, and nothing changes them after. A blank tax label shows as "Tax". The rate shows as it was typed, without trailing zeros, such as "Sales tax (8.875%)".

### Prepared for

- **R90** A quote says who it's for, under "Prepared for": the name of the deal's organization, then its main contact's name and email. Any that are blank are left out. There's no customer address.
  - A draft follows the deal, so changing the deal's organization or main contact, or their names, changes it. Sending a quote, or declining a draft, fixes them on it as they are at that moment, and nothing changes them after.

### Saving and sending

- **R91** Save quote saves the form, once however quickly it's pressed, and shows "Quote saved." Errors show beside their fields (R15), a line's beside that line's box. If the save fails, the page keeps what was typed and says so.
  - Anything typed while a save is on its way stays, still to be saved. On a new draft it carries over to the page the first save opens, with the box being typed in still focused.
  - A save that changes nothing isn't a change (R49). While someone is typing, a teammate's newer save to the same draft doesn't overwrite what they've typed, as on the Company settings page (R78), and the last save wins. Leaving the page drops anything not yet saved.
- **R92** Mark as sent, on a draft, asks first: "Mark QT-0004 as sent? It can't be changed after this. To change it later, copy it to a new draft." It saves anything typed first, then sends, so what's sent is what's on screen. Sending fixes the company's details (R99), the tax (R89) and Prepared for (R90) on the quote, records the day it was sent, and shows "Quote sent." It's refused, leaving the quote a draft with what was typed saved, when:

  | When                                 | Message                                                    |
  | ------------------------------------ | ---------------------------------------------------------- |
  | The deal is closed                   | This deal is closed, so its quotes can't be sent.          |
  | The deal has no organization         | Give the deal an organization before sending its quote.    |
  | The quote has no lines               | Add a line before sending the quote.                       |
  | The valid-until date is before today | Choose a valid-until date from today on. (beside the date) |
  | No company name is saved (R79)       | Add the company's name in Company settings first.          |

- **R93** Only a draft can be changed. A sent, accepted or declined quote's page shows the quote with no form, and the API refuses any change to its valid-until date or its lines with a 409: "QT-0004 has been sent, so it can't be changed. Copy it to make a new draft.", with accepted or declined in place of sent.
  - A teammate's save to a draft that was sent while they were editing it is refused with the same words, and what they typed stays on screen, even when the page reads the quote again.
  - If a draft is sent, accepted or declined while something typed on its page is unsaved, the page keeps the form with what was typed, shows the quote's new status chip in place of its buttons, and puts a notice under the title with the same words and "Show the sent quote" (or the accepted or declined one), which drops what was typed and shows the quote as it now is. Nothing typed there can be saved. With nothing unsaved, the page shows the quote as it now is straight away.

### Accepting and declining

- **R94** Accept, on a sent quote, expired or not, asks first, naming everything it will change, such as "Accept QT-0004? Harbor & Pine renewal will move to Won with a value of $48,000.50, and QT-0003 will be marked declined. This can't be undone." The dialog waits until it has read the deal's other quotes, saying "Checking this deal's other quotes…" meanwhile. If they can't be read, it says "Couldn't check this deal's other quotes, so it can't be accepted right now." with Try again, and Accept quote stays off.
  - Accepting does all of this in one save, so a failure leaves nothing done:
    - it marks the quote accepted, and records the day;
    - it moves the deal to Won exactly as dragging its card there does: a probability of 100% (R23), a stage-change entry (R24), a close date of today (R25), the main contact made a customer (R26), the card at the top of the Won column, and whoever accepted recorded as who moved it (R49);
    - it sets the deal's value to the quote's value, to the cent;
    - it marks the deal's other sent quotes declined, as a change by whoever accepted. Its drafts stay drafts.
  - Then a message says what changed: "Quote accepted. Harbor & Pine renewal is now Won at $48,000.50. Close date set to today. Sam Carter is now a customer.", leaving out the parts that didn't happen.
  - A deal has at most one accepted quote, and the database makes sure of it too. Accepting a draft is refused with "QT-0004 is a draft. Mark it as sent before accepting it." Accepting is refused with "This deal is closed, so its quotes can't be accepted." while the deal is closed, so accepting a quote is always what wins its deal. A won deal moved back to an open stage keeps its accepted quote, and accepting another is then refused with "This deal already has an accepted quote, QT-0004." Nothing undoes an acceptance.
- **R95** Decline, on a draft or a sent quote, asks first: "Decline QT-0004? This can't be undone." It marks the quote declined, records the day and shows "Quote declined." A declined draft has the company's details, its tax and Prepared for fixed as sending would. Declining changes nothing on the deal, and works on a closed deal's quotes too. A draft that's no longer wanted is declined, because quotes are never deleted (R97).

### Copying

- **R96** Copy to new draft, on any quote whose deal is open, makes a new draft on the same deal at once and opens it, with "Copied to QT-0012." The copy has its own number, today's date and a valid-until date 30 days after it, and the same lines in the same order, with their names, descriptions, quantities and prices, including a line whose product has since been archived. Its company details, tax and Prepared for follow the settings and the deal, as on any draft. The original doesn't change.

### No deleting

- **R97** Quotes are never deleted, so their numbers never have gaps. Neither the app nor the API has a way to delete one. `npm run seed` puts them back with the rest of the sample data (R4).
  - A quote holds its deal, so no delete may remove a deal that has quotes, whichever record it starts from (R33, R34). A deal with quotes can't be deleted: its delete dialog is titled "Annual support can't be deleted", says "This deal has 2 quotes, so it can't be deleted.", and offers only Close. On an organization or a contact, "Delete everything" is off while any deal it would delete has quotes, with the reason in place of its description, such as "Renewal has 1 quote, so it can't be deleted.", or "Renewal and 2 other deals have quotes, so they can't be deleted."; in "Choose which to delete" those deals can't be ticked, each saying "has 1 quote, so it can't be deleted"; "Delete only this record" still works. A delete that gets past the dialog, such as one sent while a teammate adds a quote, is refused with the same words, which the dialog shows, and it then reads the links again.
  - Quotes don't hold the deal's organization or main contact. When either is deleted or unlinked, the deal and its quotes stay: drafts then leave it out of Prepared for, and can't be sent until the deal has an organization again, and sent quotes keep theirs.

### The quote page

- **R98** Each quote has its own address, `/quotes/7`, and a new draft's page is `/quotes/new?deal=12`.
  - The page shows the quote's number and status, a link to its deal, its date and valid-until date, the day it was sent and the day it was accepted or declined, and who added it and last changed it (R49). A draft has its form beside the preview. Any other quote shows the preview alone.
  - An address that couldn't be a quote, or names one that doesn't exist, shows "This quote doesn't exist" with a link back to Quotes. A new draft's page for a deal that doesn't exist shows "This deal doesn't exist" with a link back to Quotes, and for a closed deal "This deal is closed, so it can't take a new quote." with a link to the deal.
  - Saving a change, sending, accepting and declining count as changes by whoever did them, and so does being declined because another quote on the deal was accepted.

### The document and the PDF

- **R99** Download PDF, on every quote's page, downloads the quote as a PDF named after its number, such as `QT-0004.pdf`, made at that moment from the quote as saved. On a draft with changes not yet saved, it saves them first. It's laid out as R83 says, and looks like the preview.
  - It shows the company's name, address, email and phone as they were fixed when the quote was sent, or declined as a draft, so a later change to the company settings never changes a quote a customer has. A draft shows them as the company settings have them at that moment. The tax follows R89 the same way. Its look is the design, accent color and logo the company settings have at that moment, whatever the quote's status.
  - A draft's PDF is marked DRAFT, and no other status is marked. A draft's Download PDF is refused with "Add the company's name in Company settings first." while no company name is saved.

### The Quotes section

- **R100** The Quotes table has Number, Deal, Organization, Status, Value, Total, Date and Valid until, sorted by Number, newest first. It's the books' table, like Products' (R70): search, sort and page stay in the address, and it works in the browser.
  - New quote is its Add button (R87). Its rows have no Edit or Delete, because only a draft can be changed and no quote can be deleted. Clicking a row opens the quote.
  - Number sorts in the order the numbers were taken, so QT-10000 comes after QT-9999, whatever the prefix was. Status sorts Draft, Sent, Expired, Accepted, Declined. Organization is the deal's organization as it is now, or none.
  - Above the table, six figures give the count and the total value of every quote, and of those in each status: All, Draft, Sent, Expired, Accepted and Declined. An expired quote counts as Expired, not Sent. They count every quote, whatever the search. Each is also a filter, as the Contacts table's status filter is (R9): it works together with the search, and stays in the address. Clearing a search with no matches clears the filter too.
  - With no quotes at all, the table says "No quotes yet. Add the first one from an open deal." with New quote. A filter with no quotes says so, such as "No expired quotes.", with a button that shows them all.

### Panels on deals and organizations

- **R101** A deal's page has a Quotes panel, after its details (R18). It lists the deal's quotes, newest first, each with its number in JetBrains Mono, its status chip and its value, and each opens its quote. On an open deal it has New quote, and on a closed one R87's line. With none, it says "No quotes yet."
  - An organization's page has a Quotes panel too (R16), listing the quotes on its deals, newest first, each with its number, status chip, value and the deal's name. A quote starts from a deal, so this panel has no New quote.

## Screens

- **Quotes table.** Laid out like Products': the page title with New quote at the right, then the figures, then the search box, then the table on a panel. The figures sit on one panel across the page, as six buttons side by side, each with the status's name in the label style, its count, and its total value in JetBrains Mono at the headline figure size. The chosen one is Sea Green with Midnight text, and the others take the page color on hover. Money, dates and the number are in JetBrains Mono. Status is a chip.
- **Status chips.** Fully round, like the Archived chip, in the course's tones, each already one of the books screens' chip tones: Draft quiet (the page color with muted text, or the panel color where the chip sits on the page, as beside the quote's number); Sent in Cerulean Deep with white text, for waiting on someone; Accepted in Sea Green with Midnight text; Expired and Declined in Raspberry Deep with white text, as Late and Lost are.
- **Quote page.** The title is the quote's number in JetBrains Mono, with its status chip after it, or "New quote" before the first save. The deal's name sits under the title as a link. The buttons sit at the right of the title:

  | Status          | Main button | Other buttons                                          |
  | --------------- | ----------- | ------------------------------------------------------ |
  | Draft           | Save quote  | Mark as sent, Decline, Copy to new draft, Download PDF |
  | Sent or expired | Accept      | Decline, Copy to new draft, Download PDF               |
  | Accepted        |             | Copy to new draft, Download PDF                        |
  | Declined        |             | Copy to new draft, Download PDF                        |

  Copy to new draft shows only while the deal is open. A new draft has Save quote alone. The main button is Sea Green with Midnight text, and the others are secondary buttons. Decline isn't a delete, so it isn't Raspberry.

  Below, two columns:
  - Left, 480px: the details panel (Date; Valid until on any quote but a draft, whose form has it; then Sent, Accepted or Declined, as each applies; and R49's line at its foot). On a draft, the form follows in its own panel: Valid until as a date box, then "Lines", then each line (its name in semibold, its description box two lines tall and growing, Quantity, Unit price with `$` at its start and mono figures, the line's amount in mono, and an icon button to remove it, labeled such as "Remove Pro license"), then Add product, which opens a searchable list with each product's price in mono and muted text.
  - Right, the rest of the width: the preview, R84's document at the column's width, its pages one under another with 24px between. It stays in view while the form scrolls. Its pages are white paper, in dark mode too. The page reads the company settings with the quote, for the look, and if they can't be read it says so with Try again.

  Enter in a one-line box saves, and in a description box it starts a new line. The dialogs for Mark as sent, Accept, Decline and the deal picker are the app's usual dialogs, and their main buttons read Mark as sent, Accept quote, Decline quote and Continue. At 1280 by 720, the title, buttons and first line fit without scrolling.

- **The quote document.** Drawn in the company's design (R84), with a quote's words in the document's places: "Quote" as its title; Date and Valid until as its dates; "Prepared for" over the organization, the contact and their email, each on its own line, with any blank left out, and the heading left out too when there's nobody; and Subtotal, the tax labeled as R89 says, and Total. A draft is marked DRAFT under its title, and a new draft has "Draft" where its number goes until it's first saved. The foot of each page has the number and the page, such as "QT-0004, page 1 of 2".
- **Panels.** Short linked lists, as the deal's and organization's other panels are, under the details panel.
- The screens come from the course's code and use Tailwind's classes on this app's tokens, like Products (see [design](design.md)).

## Known limits

- The Quotes table loads every quote and works in the browser, as Products' does (R70), so it suits hundreds or a few thousand quotes, not the R42 volumes.
- A quote's look follows the company settings as they are when it's drawn (R99), so a sent quote's PDF made today may look different from the one the customer got, with the same words and figures.
- The New quote dialog's deal picker loads every open deal too, page after page, and finds them in the browser, so it suits the same volumes.
- `npm run seed` on a database whose company settings were never saved gives sent sample quotes with a blank company, although the app itself refuses to send one (R89). The first start of a new database writes the made-up company, so only the team's database, seeded by hand, can show it.
- What only Postgres does is checked by hand on Supabase before a merge (see [testing](testing.md)): the one-accepted-per-deal index, deals worth more than $21,474,836.47 now that `deals.value_cents` is a BIGINT there, and the sums over it (the dashboard's figures, the Deals list total and an organization's open deals), which Postgres gives as `numeric` and the JSON sends as whole numbers.
- There's no Create invoice yet: it comes with invoices.
- The Copilot doesn't know about quotes yet.
