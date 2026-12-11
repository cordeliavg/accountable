# Deleting

Part of the [Accountable spec](../spec.md). The delete dialog, the linked records it lists and what each choice does.

## Requirements

### Deleting

- **R33** Delete always opens a dialog that names the record.
  - With no linked records, the dialog offers Delete and Cancel.
  - With linked records, it lists them by kind and name and offers four choices:
    - **Delete everything**: the record and every record linked to it;
    - **Delete only this record**, which keeps the linked records but unlinks them;
    - **Choose which to delete**, a checklist with every linked record unticked; the ticked ones are deleted and the rest stay, unlinked;
    - **Cancel**.

  The dialog does exactly what was chosen, in a single database transaction. What each choice will do is worked out by the backend, never by the dialog.
- **R34** The linked records are:

  | Record | Linked records | What "keep" does |
  |---|---|---|
  | Organization | its contacts, its deals | sets their organization to none (Concern 1) |
  | Contact | deals where they're the main contact, activities on their timeline | sets the deals' main contact to none; activities follow Concern 2 |
  | Deal | its activities | activities follow Concern 2 |

  "Delete everything" on an organization also deletes the activities of the contacts and deals it deletes. Deals at other organizations whose main contact it deletes are kept, with no main contact, and the dialog lists them as losing their main contact.

  No delete may remove a deal that has quotes or invoices, whichever record it starts from: such a deal can't be deleted, and on an organization or a contact the choices that would delete one are refused, with the reason in the dialog (R97, R113). An organization an issued invoice was billed to can't be deleted at all, by any choice, since the invoice belongs to it (R108): its dialog says "Acme has 2 invoices, so it can't be deleted." with only Close. The same goes for an organization a bill is from, since the bill holds its supplier (R133): "Kingsgate Properties has 12 bills, so it can't be deleted.", or "2 invoices and 12 bills" when both hold it.
- **R35** After a delete, the user goes back to the table, and a message says what was deleted, such as "Deleted Acme and 4 linked records".

## Screen

- The delete dialog lists linked records grouped by kind, with counts. It shows its three choices as large option cards, and the checklist appears under "Choose which to delete". It says which activities will go too and which deals will lose their main contact. The confirm button is Raspberry Deep and names the action, such as "Delete 3 records".
