# Concerns and risks cited in the code

Part of the [Accountable spec](../spec.md). What each "Concern N" and "Risk N" in code comments means today.

The MVP's spec opened with eight concerns, and its plan listed risks. Code comments cite them by number. This is what each one means in the product today.

**Concerns**

1. **Deals kept after their organization is deleted.** "Delete only this record" on an organization leaves its deals with no organization. Such a deal shows "No organization" in the table and on its page, and asks for one the next time it's edited (R12, R34).
2. **Activities with nothing left to belong to.** An activity that still has its other link stays on that one. An activity with no link left is always deleted with its record, and the dialog says so ("3 activities will be deleted because they belong only to this deal"). Stage-change and status-change entries always go with their record.
3. **Six stages, five brand colors.** The stages use the brand's order, with Won in the ink color (Midnight, or Sea Mist in dark mode) and Lost Raspberry ([design](design.md)).
4. **Contrast.** The brand's white text on Cerulean and Raspberry, and Sea Green, Marigold and Coral on white, fall short of WCAG AA. Small text and filled badges use deeper shades; the brand colors stay for chart marks and large fills, always with the values also shown as text. In dark mode, text uses lighter shades instead, since the deeper ones fall short on black ([design](design.md)).
5. **The Won and Lost columns would grow without end.** They show the last 90 days, and every column draws 50 cards at a time (R44).
6. **What the funnel counts.** The value of the deals created in the range that reached each stage, worked out from the stage-change entries (R37, Risk 1).
7. **Language.** English only. Other languages wait for a later change; system entries are stored as data so they can be written in any language (R41). The Copilot's answers are the exception: it replies in the language the person writes in, while its steps, cards and labels stay in English (R62).
8. **Fonts with no internet.** The fonts are bundled through `@fontsource`, so no font loads from the internet. The app reaches the internet only for Supabase (R1), and, from the backend, for OpenRouter when the Copilot is used (R64).

**Risks from the MVP build**

| Risk | What the product does                                                                                                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | The funnel always narrows: a deal counts at every open stage up to the furthest it reached, a won deal at every open stage and at Won, and a lost deal up to the stage it was lost from.                                 |
| 2    | Stage probabilities come from `GET /api/stages`; a probability typed in the same edit as a stage change is kept (R23).                                                                                                   |
| 3    | A deal created at Won or Lost is treated like a move (R25).                                                                                                                                                              |
| 4    | The Deals table has a stage filter, used by "View all in Deals" (R9, R44).                                                                                                                                               |
| 6    | A click on a card opens the deal; a drag starts after 6px (R29).                                                                                                                                                         |
| 7    | Names sort on the folded `name_key` ([data model](data-model.md)).                                                                                                                                                       |
| 8    | At R42 size, drawing every card lagged, so each column draws 50 at a time (R44).                                                                                                                                         |
| 10   | End-to-end drags move the mouse in small steps (`e2e/drag.ts`), which dnd-kit needs.                                                                                                                                     |
| 11   | Totals change at once through an optimistic update, and a failed save restores the board (R28, R32).                                                                                                                     |
| 12   | The seed empties and refills the tables in one transaction and never deletes the file. Scripts use no shell syntax, and paths are built with `pathlib`, for Windows (R4).                                                |
| 13   | A figure that can't be worked out is `null` and shows "–"; every month in a range is listed (R39).                                                                                                                       |
| 14   | "Today" comes from `clock.py`, in the signed-in person's time zone (R56); tests fix it.                                                                                                                                  |
| 15   | `search_text` holds only a record's own fields, and searches join linked records ([data model](data-model.md)).                                                                                                          |
| 16   | "Delete everything" on an organization keeps deals at other organizations, without their main contact (R34).                                                                                                             |
| 17   | A column is renumbered when the gap between two cards falls below 1e-6 ([data model](data-model.md)).                                                                                                                    |
| 18   | The API sends and receives whole cents, and more than two decimal places are refused (R14).                                                                                                                              |
| 19   | Alembic in batch mode, one short transaction per request, and one writer at a time: WAL mode and `BEGIN IMMEDIATE` on SQLite, an advisory lock on Postgres ([data model](data-model.md)).                                |
| 20   | `npm run dev` listens on 127.0.0.1 only, and the `Host` check accepts only this computer's names and the Render service's own (R1, R54, [API](api.md)). Every route but the health check needs a signed-in person (R47). |
| 21   | Tests use their own servers and database, and `/api/test/reset` and the sign-in stand-in exist only in test mode, which refuses any database that isn't SQLite (R5, R55).                                                |
| 22   | The current month's dashed line is a second series that shares the previous month's point.                                                                                                                               |

**Things to know about the books code**

The books areas' code comes from the course as it was written (see [API](api.md), "Where the books code meets this app"), so a few things exist twice. Each works; they're kept apart so that code stays as it is, and a later change can merge them.

- **Two "who" modules.** `who.py` (the course's) and `people.py` (this app's) both write `created_by` and `updated_by` and answer with `{id, name}` in the same shape (R49). Change one, and check the other.
- **Two tables.** The course's `DataTable` (in `frontend/src/finance`) serves the books sections: 50 rows a page, searched, sorted and paged in the browser. This app's serves the CRM, paged by the server (R7, R42). The difference is in [products](products.md)' Known limits.
- **Two ways to reach the database.** The books code opens its own transactions through `db.reading()` and `db.writing()`, beside the CRM's `Conn`. Both use the request's engine and the same write lock, so saves still run one at a time across both (R3).
- **Two kinds of panel on a record page.** The Quotes panels on a deal's and an organization's page come from the course (`finance/quotes/panels.tsx`) but are drawn with this app's panel markup (`.panel`, `.ph`, `.linked`), since they sit beside the CRM's own panels. Change the CRM's panels' look, and check these follow.
- **Holds on deletes.** What keeps a record from being deleted lives in the books areas (`holds.py`, each area's `HOLDS`, joined in `areas.py`), and this app's delete rules (`rules/deletes.py`) ask them before any plan is carried out, inside the delete's own transaction. A new area whose records point at a deal, an organization or a contact adds its `Hold`, or its records could block a delete with a database error rather than the dialog's words (R97). The database refuses such a delete too, since those foreign keys have no delete rule.
- **Postings live in the books areas.** Issuing, voiding, payments, bills and the opening balance post their journal entries through `books/post.py`, inside the save's own transaction. A change to how one of them saves has to keep its posting in the same transaction, or the books and the records part ways; `test_books_checks.py` (R126) catches it on the next test run.
- **`shared/` and the fonts are read when the backend loads.** `company/layout.py` and `company/fonts.py` read `shared/document-designs.json` and `shared/document-fonts.json` at import, so a missing file stops the backend starting rather than failing a download. Render builds from the whole repo, so both are there.
