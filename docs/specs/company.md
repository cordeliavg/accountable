# Company settings and documents

Part of the [Accountable spec](../spec.md). The company's own details, the numbering and adding up that quotes and invoices share, and how their documents look and print.

The code comes from the course's own line of the app (`week2day4-end`, where these requirements were B1 to B22 and V24 to V28), brought in as it is and joined to this app where they meet (see [API](api.md), "Where the books code meets this app"). Its comments still cite the course's numbers:

| Course | Here |
| --- | --- |
| B1, B2, B3 | R75, R76 |
| B4, B5, B6, B7 | R77 |
| B8, B9, B10, B11 | R78 |
| B12, B13, B14 | R79 |
| B15 | R80 |
| B16, B17 | R81 |
| B18, B19, B20 | R82 |
| B21, B22 | R85 |
| V24 to V28 | R83, R84 |
| B23, B24, B25 | R119 |

## Requirements

### The settings

- **R75** The company settings are one set of details for the whole team: the company's name, address, email and phone, a tax label and rate, the payment terms in days, the prefixes for quote and invoice numbers, and how quotes and invoices look (R82).
  - Quotes use the company's details on their documents, the tax on their totals and the quote prefix in their numbers. Each quote keeps the details and the tax as they were when it was sent, so a later save here never changes a quote a customer has (R89, R98). Invoices use them the same way, keeping what's written on them as it was when they were issued (R108).
  - The settings also hold the opening balance, the cash the business had at the start of a chosen day (R119), which is the books' first entry.
- **R76** "Company settings", in the user menu (R50), opens the Company settings page at `/settings`. It keeps the top bar, but it isn't one of its sections, so no section is marked as current while it's open.
  - Anyone signed in can see and change the settings, and everyone sees the same ones. A teammate's save shows when the page is read again, as with records. If two people save at once, the last save wins.

### Fields and rules

- **R77** Every save needs the company name, the tax rate, the payment terms, both prefixes, the design and the accent color. The address, email, phone, tax label, logo and opening balance can be blank. Spaces at the ends of a field are dropped, and an optional field left blank is saved blank.

  | Field | Rule | Message beside the field |
  |---|---|---|
  | Company name | Required | Enter the company name |
  | Address | Optional. One box of free text, over as many lines as it needs | |
  | Email | Optional. Must look like an email address (R13) | Enter a valid email address |
  | Phone | Optional. Free text | |
  | Tax label | Optional. Free text, such as Sales tax or VAT | |
  | Tax rate | Required. A percentage from 0 to 100, with at most three decimal places, such as 8.875 | Blank, not a number or out of range: Enter a rate from 0 to 100%. More than three decimal places: Use at most three decimal places |
  | Payment terms | Required. A whole number of days from 0 to 365 | Enter a whole number of days from 0 to 365 |
  | Quote prefix | Required. 1 to 10 characters, using only the letters A to Z in either case, digits and hyphens. A new one can't be the start of an invoice's number | Blank: Enter a prefix, such as QT-. Too long, or another character: Use up to 10 letters, digits and hyphens. The start of an invoice's number: Clashes with invoice INV-0007, which starts with it, ignoring capitals |
  | Invoice prefix | As the quote prefix, and it can't clash with it, or be the start of a quote's number | Blank: Enter a prefix, such as INV-. Too long, or another character: as the quote prefix. A clash: Clashes with the quote prefix. Neither can start with the other, ignoring capitals. The start of a quote's number: Clashes with quote QT-0001, which starts with it, ignoring capitals |

  - The backend checks every value, whatever sends it, and refuses a save with any bad value, with a message for each bad field, beside the field on the page (R15) and in the API's 422. The page checks the same rules before it sends anything. The checks apply to the settings as they'd be after the save, so a save that leaves out the company name is refused while none has been saved.
  - The two prefixes can't be the same, ignoring capitals, and neither can start with the other, so a quote's number and an invoice's can never be the same. A prefix being changed also can't be the start of a number the other kind has already taken, ignoring capitals, since that number may come from a prefix since changed. A prefix left as it is isn't checked against the numbers again. Prefixes are kept exactly as typed.
  - The tax rate is checked from the digits as typed and never passes through a binary fraction, so 8.875 stays exactly 8.875 on the page, in the API and in the database. Trailing zeros don't count as decimal places, so 8.8750 is accepted as 8.875, and .5 and 5. are numbers too. Once saved, it shows without trailing zeros. A rate sent to the API as a JSON number is checked from every digit sent, so 8.8750000000000001 is refused, not rounded.

### Saving

- **R78** Save settings saves the whole form, once however quickly it's pressed, and shows "Settings saved."
  - Anything typed while the save is on its way stays, still to be saved. If the save fails, the page keeps what was typed and says why (R15). A save that changes nothing isn't a change, so who last changed the settings stays as it was (R49).
  - The page shows who last changed the settings, such as "Last changed by Luis Ortega" (R49), from the token of whoever saved. Settings nobody has saved show no such line.
  - While someone is typing on the page, a teammate's newer save doesn't overwrite what they've typed: the form takes the newer values only if nothing has been typed since it was filled or last saved. Leaving the page, or the session ending, drops anything not yet saved.
  - If the settings can't be read, the page says "Couldn't load this." with Try again, and shows no form, so blank boxes can never be saved over the real settings. If a later read fails with the form showing, the form stays, with "Couldn't refresh this, so it may be out of date."

### Starting values

- **R79** A new database, such as `npm run dev:offline`'s and the tests', starts with a made-up company that sells the kind of work in the sample deals. It's "Sample data", saved by nobody (R49). Its email uses `.example` and its phone number is in the 555-0100 to 555-0199 range kept for fiction.

  | Field | Sample company |
  |---|---|
  | Company name | Plainsong Systems |
  | Address | 48 Orchard Row, Suite 210, then Brooklyn, NY 11201 on a second line |
  | Email | `accounts@plainsong.example` |
  | Phone | (718) 555-0142 |
  | Tax label and rate | Sales tax, 8.875% |
  | Payment terms | 30 days |
  | Prefixes | QT- and INV- |
  | Design and accent color | Banner, in `#0E6B6B`, a deep teal |
  | Logo | A made-up logo for Plainsong Systems, a PNG kept with the sample data |

  - The team's database, which existed before the company settings came in, doesn't get the made-up company, so its name can never end up on a real quote. It starts with the defaults: the name, address, email and phone blank, Sales tax at 0%, 30 days, QT- and INV-, the Classic design in Midnight `#073B4C`, and no logo, with no one as having changed them.
  - `npm run seed` leaves the company settings as they are, as it leaves people and their settings (R4): they're the business's details, not records, and it can run on the team's database. The tests' reset puts the made-up company back.
  - Until someone saves a company name, the page says "No company name yet. Enter one below."

### For quotes and invoices

- **R80** Each quote takes a number when it's first saved (R87), and each invoice when it's issued (R108): its prefix as the settings have it at that moment, then the next in that kind's own count, with at least four figures, such as QT-0001, QT-0002, and QT-10000 after QT-9999.
  - Quotes and invoices are counted apart. A number is taken inside its document's save, under the write lock (R3), so two documents saved at once never get the same number, and a save that fails gives its number back, so none is skipped.
  - Changing a prefix changes the next number's start but not its count. `npm run seed` starts each count again at 1, since it puts back every quote and invoice.
- **R81** A line's amount is its quantity times its unit price, in whole cents. The subtotal adds up the lines. The tax is worked out once, on the subtotal, never line by line, at the tax rate, to the nearest cent, with halves rounding up, and the total is the subtotal plus the tax.
  - Both sides work it out in whole numbers: the backend for what it saves, never from totals the browser sends, and the browser for what a page shows before saving, through BigInt, since past a subtotal of about $900 million the product is too big for a JavaScript number to hold exactly. Both run the cases in `shared/totals-cases.json`.
  - A quantity is a whole number from 1 to 1,000,000; anything else is refused with "Enter a whole number from 1 to 1,000,000". Typed, it can have commas in threes. A subtotal is at most $1 trillion, the most a deal is worth (R69), with "Keep the subtotal to $1 trillion or less".

### Documents

- **R82** A Documents panel on the page sets how quotes and invoices look: one of three designs, Classic, Banner or Ledger (R84), an accent color, and the company's logo (R85). They're settings like the rest, saved by Save settings and covered by R76 to R78. A quote takes them as they are when it's drawn, whatever its status.
  - Beside the choices, a preview shows a made-up sample invoice in the chosen design, accent color and logo, and changes as soon as one is chosen, before anything is saved. It has the company's details as they are on the page, a Bill to, three lines and the tax at the page's rate, drawn as a quote's preview is, so it's what the PDF will look like.
  - The accent color is a hex color, picked with the browser's color picker or typed, such as `#0E6B6B`. It must stand at least 4.5:1 against white, so text in it on white, and white text on it, can both be read in print. It's kept as `#` and six capital hex digits. The backend and the page check it by WCAG's contrast formula, and both run the cases in `shared/accent-cases.json`.

  | Field | Rule | Message beside the field |
  |---|---|---|
  | Design | Required. Classic, Banner or Ledger | Choose a design |
  | Accent color | Required. `#` and six hex digits, at least 4.5:1 against white | Not a hex color: Enter a color as # and six hex digits, such as #0E6B6B. Too light: Too light to read on white. Choose a darker color |

- **R83** A document's PDF is US Letter. One too long for a page carries on to the next, with the lines' headings repeated at the top of each new page and the totals after the last line. A line moves whole to the next page if it doesn't fit, unless it's taller than a page on its own, in which case it carries on from page to page, with its quantity, unit price and amount beside its first part. Each page ends with the number and the page, such as "QT-0004, page 2 of 3".
  - The preview on the page shows the same pages, one under another, with the lines broken and the pages turned at the same places, because both are laid out by one layout, from the same answer.
  - Anything typed into a document or the settings appears as the plain text it is, never as markup, so `<b>Acme</b> & Co` shows exactly that, and line breaks are kept.
  - The fonts are embedded, so the PDF looks the same on any computer, and nothing loads from the internet (Concern 8). They hold the Latin alphabets, accents included. A character they don't have, such as Chinese or an emoji, is left blank, with the rest of its text as typed.
- **R84** There are three designs. Each holds the same things: the logo and the company's name, address, email and phone, the document's title, number and dates, who it's for, the lines (each with its name, its description under it, its quantity, unit price and amount), then the subtotal, the tax with its label and rate, such as "Sales tax (8.875%)", and the total.

  | Design | How it looks |
  |---|---|
  | Classic | The logo and the company's details at the top left, and the title in the accent color at the top right, with the number and dates under it. The lines' headings and the total are in the accent color. |
  | Banner | A solid block of the accent color across the top of the page, with the title, the number and the total in white. The logo, the company's details and who it's for sit side by side below it, and the total sits in a solid block of the accent color with white text. |
  | Ledger | The company's name large in Instrument Serif at the top, with the logo at the right. Everything is in ink, with the accent color on the title and the total only, and the lines' rows are tinted grey on every other row. |

  - All three set their words in Instrument Sans and their figures in JetBrains Mono, as the app does, with Ledger's headings in Instrument Serif. The logo fits inside 2 inches by 0.75 inches, keeping its shape. None has a gradient or a line along one edge, and rows are separated by space or tints.
  - The page is paper: white, with its own ink, `#1F2A30`, and muted ink, `#5B6970`, in both of the app's modes, since it shows what the customer gets. DRAFT is in the muted ink. Every color on the page stands at least 4.5:1 against white. These colors come from the designs' own description (`shared/document-designs.json`), which the previews and the PDFs both read, not from the app's tokens.

- **R85** Choose logo takes a PNG or a JPEG of up to 1 MB and at most 2,000 pixels on each side. The backend reads the file itself and refuses anything that isn't really a PNG or a JPEG, whatever its name or type, SVG included, since an SVG can carry a script. The page checks the size and the name's ending first, but the backend's check is the one that counts. Remove logo takes it away, and like the rest, the choice is saved by Save settings.
  - The logo is kept in the database with the settings, because Render's disk keeps nothing. With no logo, a document leaves its space out, and the company's name stands in its place.

  | Field | Rule | Message beside the field |
  |---|---|---|
  | Logo | Optional. A real PNG or JPEG, up to 1 MB and 2,000 pixels on each side | Not a PNG or JPEG: Choose a PNG or JPEG image. Too big: Choose an image of 1 MB or less. Too many pixels: Choose an image no more than 2,000 pixels wide or tall |

### Cash

- **R119** The opening balance is the cash the business had in the bank at the start of a chosen day, entered once. It's two fields that go together, the amount and the day it's as of, on a Cash panel. They're settings like the rest: saved by Save settings, shared by the whole team, and covered by R76 to R78. Both blank means there's no opening balance, which is how the settings start, and clearing both takes it away.
  - The amount is in dollars and cents, read by its digits as a price is (R69), and kept as whole cents. It can be below zero, typed with a minus sign in front, for an account that was overdrawn. The date can't be after today, the backend's for a save and the page's as it's typed, and a date that was fine when it was saved stays fine. A save that changes other settings checks the opening balance as it will be saved.

    | Field | Rule | Message beside the field |
    | --- | --- | --- |
    | Opening balance | Optional, but needed when As of has a date. Dollars and cents, at most two figures after the point, from -$1 trillion to $1 trillion | Not an amount: Enter an amount in dollars and cents, such as 25,000.00. Past the limit: Keep the opening balance within $1 trillion either way. With a date but no amount: Enter the opening balance |
    | As of | Optional, but needed when there's an opening balance. A date, not after today | With an amount but no date: Choose the date of the opening balance. After today: The date can't be in the future |

  - It's the first entry in the books (R122): saving one debits Cash and credits Owner's equity, dated its date, in the same transaction as the save (R124), and the entry names whoever saved. Changing its amount or its date reverses that entry and posts a new one, and clearing it only reverses, each reversal dated as the entry it reverses (R123). A save that leaves the opening balance as it was posts nothing, and an opening balance of $0.00 posts no entry. An amount below zero swaps the two sides, so Cash goes down.
  - The made-up company of a new database (R79) has an opening balance of $40,000.00 on the first day of the month eleven months before this one, the first of the last 12 months, so the sample books start with cash. The dashboard's cash flow will count from it, with `reports`.

## Screens

- **Company settings page.** The page title, "Company settings", at the top left, with R78's "Last changed by" line under it in muted text, and Save settings at the top right, level with the title. Below, two columns of panels, each half the width:
  - Left: a Company panel with Company name, Address (four lines tall, growing as lines are typed), Email and Phone. While no company name is saved, R79's message sits under its heading, after an Info icon in Cerulean, with no box behind it.
  - Right: a Tax panel with Tax label and Tax rate, then a Quotes and invoices panel with Payment terms, Quote prefix and Invoice prefix.
  - Left, under the Company panel: a Cash panel with Opening balance (with `$` at its start, its figures in JetBrains Mono) and As of side by side, and under them the hint "The cash in the bank at the start of that day, and the books' first entry. Put a minus sign in front if the account was overdrawn." The rate box has % after it and the terms box has days after it, in muted text. Under each prefix, the hint "Up to 10 letters, digits and hyphens."
  - Across the whole width below them, a Documents panel: on its left, about 40% of the width, Design (the three designs as cards side by side, each with a small drawing of its page and its name, working as one radio group, so the arrow keys move between them, with the chosen one ringed in Sea Green), Accent color (a round swatch that opens the browser's color picker, with the hex box beside it) and Logo (the logo on a white tile, or "No logo" in muted text, with Choose logo and Remove logo, and the hint "PNG or JPEG, up to 1 MB."); on its right, the sample invoice's first page, scaled to fit.
  - Enter in a one-line box saves, and in the address box it starts a new line. There's no dialog and no Cancel: leaving the page drops a change. At 1280 by 720, the company and tax panels and the button fit without scrolling.
- The page comes from the course's code and uses Tailwind's classes on this app's tokens, like Products (see [design](design.md)).

## Known limits

- The company settings are shared by the whole team, with no roles: anyone signed in can change the prefixes, the tax or the logo.
- A document's look follows the settings as they are when it's drawn, so changing the design or the logo changes how every quote looks, sent ones included, while their words and figures stay as they were fixed (R89, R98).
