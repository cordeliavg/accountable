# Organizations, contacts and deals

Part of the [Accountable spec](../spec.md). Their tables, their fields and validation, and their record pages with timelines.

## Requirements

### Tables (Organizations, Contacts, Deals)

- **R7** Every table has:
  - a search box that matches as the user types (after a 200 ms pause), ignoring case and accents, so "Mexico" finds "México". Every word typed must match. It matches the text columns shown: Contacts also match their organization's name and their status, and Deals their organization's name, their main contact's name and their stage;
  - columns that sort when their heading is clicked, with a second click reversing the order. Names sort ignoring case and accents: "Álvaro", "beta", "Zulu";
  - an "Add" button;
  - Edit and Delete on each row;
  - 25 rows per page, with paging. When a delete empties the last page, the table goes back to the new last page.

  The search, sort, page and filter are kept in the page's address, so a refresh keeps them.

- **R8** Clicking a row's name opens the record's page.
- **R9** The Contacts table has a status filter: All, Lead, Qualified or Customer. The Deals table has a stage filter: All or one of the six stages.
- **R10** In the Deals table and on pipeline cards, an open deal whose expected close date is before today shows a "Late" badge.
- **R11** A table with no rows shows an empty state with an Add button. A search with no results says so and offers to clear the search.

### Records and validation

- **R12** These fields are required. Everything else is optional.
  - Organization: name. It also has a website, an industry (free text) and notes.
  - Contact: name. It also has an email, a phone, a job title, an organization and a status (Lead by default).
  - Deal: name, organization, value and stage. It also has a main contact, a probability and a close date. A Won or Lost deal's close date can be changed but not removed ("Enter the date it closed").
  - Activity: type, description, and a contact or a deal.

  A deal left without an organization (Concern 1) shows "No organization" and asks for one the next time it's edited.

- **R13** An email, when given, must be a valid address.
- **R14** A value is a whole or decimal number of US dollars, from 0 to $1 trillion, the most a quote can be worth (R81), with at most two decimal places. A probability is a whole number from 0 to 100.
- **R15** A form shows its errors beside each field and keeps what the user typed. A form that's missing several required fields names all of them at once.

### Record pages

- **R16** An organization's page shows its details, its contacts, its deals, the quotes on its deals (R101), its invoices (R113) and the bills it has sent as a supplier (R140). The page also has Add contact and Add deal buttons, which create the record already linked to this organization.
- **R17** A contact's page shows:
  - their details, their organization (as a link) and their deals;
  - their timeline, with a "Show deal activity" switch, on by default;
  - a "Log activity" button;
  - an "Add deal" button, which opens the deal form with this contact as main contact and their organization chosen. For a contact with no organization, the form asks for one and keeps the contact.
- **R18** A deal's page shows:
  - its details, its organization and its main contact;
  - its quotes, with New quote while it's open (R101);
  - its invoices, with New invoice while it's won (R113);
  - its stage, probability and close date;
  - its timeline and a "Log activity" button.
- **R19** Timelines are newest first. They show notes, calls, emails, stage changes ("Moved from Proposal to Negotiation", "Created in Won") and status changes ("Became a customer: [deal] won", "Status changed from Lead to Qualified"), each with its date and time and who added it (R49). Changing a contact's status in their edit form adds a status-change entry.

## Screens

- **Tables.**
  - The search box and any filters sit above the table.
  - The table sits in a panel, with header labels in muted text and amounts right-aligned in mono.
  - Edit and Delete appear as icon buttons with labels for screen readers.
  - Status and stage appear as soft-colored pills with text.
- **Record pages.** Two columns:
  - On the left, a panel with the details and an Edit button. On every kind of record the last detail is "Added", the date the record was added. The panel ends with who added the record and who last changed it (R49), then the linked-records panels.
  - On the right, the timeline panel, with "Log activity" at its top.
  - In the timeline, each entry has an icon for its kind, the text, the time and who added it, and Edit and Delete for notes, calls and emails. System entries are quieter: muted text and a small stage-color dot.
