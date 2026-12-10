# Intent: Quotes, and the company's settings

## Problem

The team can track a deal from first call to Won, and since `products` it has a price list, but it still can't send a customer a price. Quotes are written outside the app, so nothing links a quote to its deal, the deal's value drifts from what was offered, and nobody can see which offers are out, expired or accepted. The course's own line of the app (`week2day4-end`) already has quotes, built and tested, with the company's details they need: its name, address, tax and the numbering of its documents.

## Proposed outcome

The second of the books changes (see `docs/changes/products/intent.md`, "Order of the books changes"). It brings the course's quotes and company settings the way `products` brought the price list: its code as it is, joined to this app through the bridge `products` built, so they look and behave like the rest of Accountable.

**Company settings** (the course's `settings.md`, B1 to B22):
- One set of details for the whole team: the company's name, address, email and phone, a tax label and rate, payment terms in days, and the prefixes for quote and invoice numbers, such as `QT-` and `INV-`.
- How quotes and invoices look: one of three designs (Classic, Banner, Ledger), an accent color that stands 4.5:1 against white, and the company's logo (a PNG or JPEG of up to 1 MB), with a preview that changes as they're chosen.
- A Company settings page, opened from the menu under the person's initials. Anyone signed in can see and change it, and the page shows who last changed it (R49).
- A new database starts with a made-up company. The team's database starts with none, so no made-up name ever reaches a real quote.

**Quotes** (the course's `quotes.md`, Q5 to Q37):
- A quote offers prices to the customer on one deal: lines from the price list, each with a quantity and a price, a subtotal, the tax worked out once on it, and a total. Each line keeps the product's name and price as they were, so a later change to the product never changes a quote.
- A quote is a draft, sent, accepted or declined, and its status only moves forward. A sent quote past its valid-until date shows as Expired.
- A draft takes its number (`QT-0004`) when it's first saved, and can be changed until it's sent. Sending fixes the company's details, the tax and who it's for on the quote.
- Accepting a sent quote moves its deal to Won, as dragging its card there does, sets the deal's value to the quote's, and declines the deal's other sent quotes, all in one save. A deal has at most one accepted quote.
- Quotes are copied, never deleted, so their numbers have no gaps.
- Each quote has its page, with a preview of the document and Download PDF. The PDF looks like the preview, in the chosen design.
- Under Sales in the top bar, a Quotes section has a table of every quote, with six figures above it: the count and value of All, Draft, Sent, Expired, Accepted and Declined.
- A deal's page and an organization's page get a Quotes panel listing their quotes.

**The bridge, extended:**
- Accepting a quote uses this app's own move to Won, so the deal's probability (R23), stage-change entry (R24), close date (R25) and customer status (R26) are made exactly as a drag makes them, and the move is recorded as whoever accepted (R49).
- A deal's value is in dollars and cents here, so accepting sets it to the quote's subtotal to the cent, not rounded to whole dollars as in the course.
- The course's company settings route is `/api/settings`, which in this app is each person's own settings (R51). Here it's `/api/company`.
- A quote holds its deal, so this app's delete dialog (R33, R34) learns to say when a deal can't be deleted, and why (see the owner's decisions below).
- The PDFs need `reportlab` and `pillow`, and the fonts they use are bundled, so nothing reaches the internet (Concern 8).

## Owner's decisions (proposed, to confirm)

1. **Deleting a deal that has quotes.** The course refuses: "This deal has 2 quotes, so it can't be deleted.", so a quote is never left pointing at nothing. Recommended: the same here. For an organization, "Delete only this record" still works, since its deals and their quotes stay. "Delete everything" is refused when any of its deals has quotes, with the same kind of message.
2. **The opening balance**, which is also part of the course's company settings (B23 to B25), comes with the bookkeeping in `invoices`. It's the first entry in the books and the start of the cash flow, so it means nothing before them.
3. **The top bar's search** doesn't find quotes, as in the course. Recommended: keep it so for now, and add quotes by number later if the team asks.

## Constraints

- The course's code is reused, not rewritten. Changes to it are limited to where it meets this app, and each one is listed in the plan, as in `products`.
- The design stays this app's: its tokens, fonts, light and dark mode. The document designs and the accent color are the customer's paper, so they look the same in both modes, as in the course.
- Quotes follow this app's rules: sign-in on every route (R47), who added and changed it (R49), saves one at a time (R3), the person's own today for dates and Expired (R56), errors in the API's shape.
- The migration only adds tables, so code from before it still runs on the database it leaves (R2).
- The sample data includes the made-up company and quotes on the sample deals, including an accepted quote on won deals, worth the deal's value. Every sample record is "Sample data" (R49).

## Not in this change

- **Create invoice** on an accepted quote (the course's Q38): it comes with invoices.
- The opening balance (decision 2).
- The Copilot's tools for products and quotes: a later change, once the books features are in, as planned.
- Quotes in the top bar's search (decision 3).
- Sending quotes by email from the app, quotes in other currencies, discounts on lines.

## Success criteria

1. `npm run check` passes, with the course's own quotes and company settings tests running in it.
2. Company settings can be read and saved by anyone signed in. Bad values are refused beside their fields, and the page shows who last changed them.
3. A draft quote can be started from an open deal, given lines from the price list, saved with its number, and sent. Its totals and tax are right to the cent.
4. Accepting a sent quote moves its deal to Won exactly as a drag does, with the quote's value, and declines the deal's other sent quotes.
5. A quote's PDF downloads and matches its preview, in each of the three designs, with and without a logo.
6. The Quotes section, its figures, and the Quotes panels on deals and organizations show the right quotes and statuses, Expired included.
7. A deal with quotes can't be deleted, and its delete dialog says why.
8. The new screens follow this app's design in both modes, and every existing screen looks as it did, apart from the Quotes panels and the new menu items.
