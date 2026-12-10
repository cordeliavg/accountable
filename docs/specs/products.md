# Products

Part of the [Accountable spec](../spec.md). The price list: what the business sells, its table, its form, archiving and its page. Quotes take their lines from it (R88), and invoices will.

The code comes from the course's own line of the app (`week2day4-end`, where these requirements were G1 to G12), brought in as it is and joined to this app where they meet (see [API](api.md), "Where the books code meets this app"). Its comments still cite the course's numbers:

| Course | Here |
| --- | --- |
| G1 | R67 |
| G2 | R68 |
| G3, G4 | R69 |
| G5, G6, G7 | R70 |
| G8 | R71 |
| G9, G10 | R72 |
| G11 | R73 |
| G12 | R67 (who added and changed it), R73 (a product that doesn't exist) |

## Requirements

### The price list

- **R67** Products is the price list: what the business sells, each with a name, an optional description, a unit price, and whether it's active or archived.
  - It's under **Sales** in the top bar (R74), at `/products`, and each product's page is at `/products/{id}`.
  - Deals don't name products. Quotes do (R88), and invoices will, each line copying a product's name and price as they are when it's added.
  - Each product keeps who added it and who last changed it, like every record (R49). Archiving and restoring count as changes.
- **R68** A product's name is required and unique, ignoring case in any language, the same on SQLite and Postgres.
  - Spaces at either end are dropped first. So "Pro license" can't be added beside "PRO LICENSE", and "Émile" clashes with "émile", but not with "Emile".
  - A name has at most 200 characters, so its key always fits the database's unique index on Postgres.
  - Archived products count, so restoring one can never make two products with the same name. A product can change the case of its own name.
  - A name that's taken gets "A product with this name already exists" beside it, or, if the product with that name is archived, "An archived product has this name. Restore it or choose another." The form, the API and the database each refuse it, so two saves at once can't both get through. A longer name gets "Keep the name to 200 characters or fewer".
- **R69** A unit price is in US dollars and cents, from $0.00 to $1,000,000,000,000.00, the same limit as a deal's value.
  - It's kept and sent as a whole number of cents (`unit_price_cents`), never as a decimal, so $49.50 is 4950.
  - It shows with its cents everywhere, as `$49.50` or `$1,250.00`: in the table, on the product's page, in the top bar's search and in the form.
  - The Unit price box takes a price as people write it: `49.50`, `49.5`, `49`, `1,250` or `$1,250.00`. Anything else, such as a third figure after the point, a minus sign or letters, gets "Enter a price in dollars and cents, such as 49.50". What's typed becomes cents by its digits, never through floating point. Editing a product shows its price with two figures after the point, such as `1250.00`.

### The Products table

- **R70** The Products table has Name, Description and Unit price, sorted by Name to start with.
  - The description shows on one line, cut short with "…" if it doesn't fit, and in full on the product's page. Unit price sorts by amount.
  - Its search matches the name and the description as the person types, ignoring case. Sorting ignores case and accents. Search, sort and page stay in the page's address, like the other tables (R7). Unlike them, it shows 50 rows a page, and it loads the whole price list at once and searches, sorts and pages it in the browser (see Known limits).
  - Archived products are hidden until "Show archived", beside the search box, is ticked. It shows how many there are, such as "Show archived (2)", and stays in the address. Ticked, archived products sort among the rest, with an "Archived" chip after the name, and Restore in place of Archive on their rows.
  - With no products at all, the table invites the first one (R11). If every product is archived and "Show archived" is off, it says "Every product is archived." with a button that shows them. A search with no matches says so and offers to clear the search, and if archived products match while they're hidden, it also says how many, such as "2 archived products match.", with a button that shows them. Clearing the search leaves "Show archived" as it was.
  - Edit, and Archive or Restore, are icon buttons at the end of each row, with labels for screen readers such as "Archive Pro license". There's no Delete.

### Adding and editing

- **R71** Add product and Edit open the same form in a dialog.
  - Name and Unit price are required, and Description is optional and can run to several lines. There's no Active box: a product is added active, and Archive and Restore change it.
  - Errors show beside each field and the form keeps what was typed (R15). A save happens once, however quickly its button is pressed, and if it fails the dialog stays open and says why.

### Archiving

- **R72** Products are archived, never deleted. Neither the app nor the API has a way to delete one (only the tests, in test mode, can empty the price list: [API](api.md)).
  - Archive is on each active product's row and page, and Restore on each archived one's. Neither asks first, because each undoes the other.
  - Archiving shows "Product archived." with a Restore button, which stays for 10 seconds, and restoring shows "Product restored." Each happens once, however quickly its button is pressed, and one that fails says so and leaves the product as it was.
  - An archived product keeps its name, price and description, and can still be edited. It's left out of the top bar's search (R52), and its page and address still work. Archiving a row while "Show archived" is off takes it out of the table, and focus moves to the table's search box.

### The product's page

- **R73** A product's page shows its name, with an "Archived" chip if it's archived, its unit price, whether it's active or archived, its description, and who added it and last changed it (R49).
  - It has Edit, and Archive or Restore, which stay on the page.
  - There's no timeline, since nothing is logged against a product, and no list of quotes yet.
  - An address that couldn't be a product, or names one that doesn't exist, shows "This product doesn't exist" with a link back to Products, like the other record pages.

## Screens

- **Products table.** Laid out like the other tables (see [records](records.md)): the page title with "Add product" at the right, then the search box with "Show archived" after it, then the table on a panel. Unit prices are in JetBrains Mono, right-aligned. Archive and Restore use lucide-react's archive and archive-restore icons.
- **Archived chip.** Fully round, in `--field-quiet` with `--ink` text, like the Lead pill: quiet on purpose, since an archived product needs no attention.
- **Product page.** The two columns of the other record pages. The page title is the product's name, with the Archived chip after it, and Edit and Archive, or Restore, at the right. The left column holds the details panel: the unit price in JetBrains Mono at the headline figure size, whether it's active or archived, and who added it and last changed it at its foot (R49). The right column holds the description on a panel of its own, in body text with its line breaks kept, or "No description." in muted text.
- **Product form.** A dialog like the other forms, with Name, Description as a box about four lines tall, and Unit price, which shows `$` at its start and its figures in JetBrains Mono. The button reads "Save product".
- The screens come from the course's code and use Tailwind's utility classes, whose theme points at this app's design tokens, so they follow the brand, the mode (R45) and the contrast rules like every other screen (see [design](design.md)).

## Known limits

- The Products table loads the whole price list and works in the browser, as the course built it, so it suits a price list of hundreds or a few thousand products, not the R42 volumes of the CRM's tables.
- Its search ignores case but not accents, and it matches as the person types with no pause, unlike the CRM's tables (R7). The top bar's search ignores both (R52).
- The Copilot doesn't know about products yet.
