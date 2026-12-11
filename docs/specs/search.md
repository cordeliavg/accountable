# Search

Part of the [Accountable spec](../spec.md). The search box in the top bar, which finds any organization, contact, deal or active product by its name.

## Requirements

- **R52** The top bar has a search box on every page once the person is signed in.
  - It searches as the person types, after a 200 ms pause. It matches organizations, contacts, deals and active products by name, ignoring case and accents as the tables do (R7), so "mexico" finds "Casa Solana México". Every word typed must match part of the name, in any order.
  - It works the same on Postgres and on SQLite: it matches the folded `name_key` ([data model](data-model.md)), with no SQL that only one of them understands, and it takes `%` and `_` as text.
  - The results open in a list under the box, in four groups, Organizations, Contacts, Deals and Products, each sorted by name and each showing at most 5. A group with more says how many it shows, such as "5 of 12", beside its heading, and typing more narrows it down. A group with no results is left out. With no results at all, the list says: No organizations, contacts, deals or products match "…". Archived products aren't searched (R72).
  - Each result shows its name and a muted line: an organization's industry, a contact's organization, a deal's organization and stage, and a product's unit price with its cents, in JetBrains Mono (R69).
  - Clicking a result, or reaching it with the arrow keys and pressing Enter, opens its record page, closes the list and empties the box. Escape closes the list, and a second Escape empties the box. A click outside closes the list. An empty box shows no list.
  - All four groups come from one request (`GET /api/search`). An answer to an earlier search that arrives late never replaces the answer to a later one.

## Screen

- The search box sits at the right of the top bar, just left of the initials button: 240px wide, giving way down to 152px when the window is too narrow for the top bar's sections and it together, so the bar fits at 1,280px (R74), with a search icon, the placeholder "Search", and the label "Search organizations, contacts, deals and products" for screen readers.
- The results list is a panel 400px wide, lined up with the box's right edge, in the `--raised` color, rounded 12px, with no outline and the dialog shadow. It's up to 480px tall and scrolls past that.
  - Group headings are small and muted, with their counts in mono.
  - Each result has its name in ink and its muted line under it. A deal's stage shows as its color dot and its name.
  - The result under the pointer has the `--raised-hover` fill. The one reached with the keyboard also has a `--cerulean-text` outline.
- For screen readers, the box is a combobox with a list of options, and the number of results is announced, such as "8 results".
