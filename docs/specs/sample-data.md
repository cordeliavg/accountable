# Sample data

Part of the [Accountable spec](../spec.md). What the sample data holds, and the larger data set for speed tests.

One sample data file, in English (`backend/accountable/seed/sample_data.py`). Every company and person is made up, with no real brands. Its records have no person who added them, and show "Sample data" instead (R49). Putting it back keeps the people who use Accountable and their settings (R4).

- **16 organizations**, and the six suppliers below, 22 in all, across software, manufacturing, retail, healthcare, logistics, education, hospitality and professional services. One, "Casa Solana México", has an accent for the search.
- **45 contacts**: about half leads, a quarter qualified and a quarter customers. A few have no organization.
- **52 deals**, with values from $2,000 to $250,000:
  - every stage represented;
  - won and lost deals spread over the past 12 months, so every range shows data;
  - open deals expected to close over the next 4 months;
  - 3 or 4 late deals;
  - a full stage history for every deal.
- **12 products**, from a $49.50 monthly seat to a $9,600 site license, two of them archived. One description runs to two lines and one is blank, so the product's page shows both. Each was added on its own day over the last ten months.
- **The made-up company**, Plainsong Systems, in the Banner design with its own logo (R79), on a new database only.
- **Quotes on the sample deals**, built from the sample products: on each deal in Proposal and Negotiation, one or two quotes in turn drafts, sent, expired, declined and copied, and an accepted quote on each deal won this month or in the two months before, with lines worth the deal's value to the cent. Each is dated from its deal's own stage changes, so none is older than the day its deal reached Proposal, and an accepted one was accepted on the day its deal was won. Like the rest, they're "Sample data".
- **Invoices on the won deals of the last 12 months**, each with the lines its deal was sold with, so its subtotal is the deal's value, and linked to the deal's accepted quote where it has one (R118). Each is issued the day after its deal was won, so INV-0001 is the oldest. The newest of this month's wins are drafts; one deal from about four months ago was invoiced, voided, and invoiced again and paid; two in each of the four overdue groups (1 to 30, 31 to 60, 61 to 90 and over 90 days late) are left for different organizations, some part paid; about two not yet due are part paid and the latest two left issued, or one of each when only two are not yet due (so on days 1 to 18 of a month every status has an invoice; later, the CRM's last wins of the month before are past due, and Issued, Part paid or both can have none); the rest are paid, in one or two payments, so each of the last 12 months has a payment.
- **Six suppliers and their bills over the last 12 months**, from the course: an office landlord, a hosting company, a software vendor, a contractor, a travel agent and a marketing agency, with no contacts or deals, and four of the sample customers that send bills too. Each bill is due 30 days after its bill date. One due today or later is unpaid; one due before today was paid a few days before its due date, apart from nine left overdue, so there are always bills due in the next 30 days and overdue ones, and unpaid bills at every age past due, ready for Aged balances in `reports`.
- **The books**: the entries those invoices, payments and bills post, by the same code a save uses (R125), and the made-up company's opening balance of $40,000.00 (R119), on a new database only.
- **About 150 notes, calls and emails**: 5 overdue follow-ups, 6 due in the next two weeks, some done, and a few deal activities kept off the contact's timeline.

Dates are stored relative to the day of seeding, so the data looks current whenever it's loaded, and the late deals and overdue follow-ups stay late and overdue. Won and lost deals are placed "so many months ago, on such a day of the month", so no calendar month is skipped.

`backend/accountable/seed/volume.py` fills a separate database with the R42 volumes, to test and try the app at that size. It writes only to a SQLite file of its own, and refuses the app's own database and any Postgres address.

## Known limits

- Times in the sample data are in UTC; the app shows them in the browser's time zone.
- From about the 19th of a month, fewer than two sample invoices are not yet due: the CRM's last wins of the month before are past their 30 days, and this month's one win is the draft. So Issued, Part paid or both have no invoice, and the end-to-end test that expects every status in the Invoices filter fails until the next month begins. More recent wins in the CRM sample, or a new drafts rule, would fix it; both change the CRM sample's figures.
