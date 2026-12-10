# Sample data

Part of the [Accountable spec](../spec.md). What the sample data holds, and the larger data set for speed tests.

One sample data file, in English (`backend/accountable/seed/sample_data.py`). Every company and person is made up, with no real brands. Its records have no person who added them, and show "Sample data" instead (R49). Putting it back keeps the people who use Accountable and their settings (R4).

- **16 organizations**, across software, manufacturing, retail, healthcare, logistics, education, hospitality and professional services. One, "Casa Solana México", has an accent for the search.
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
- **About 150 notes, calls and emails**: 5 overdue follow-ups, 6 due in the next two weeks, some done, and a few deal activities kept off the contact's timeline.

Dates are stored relative to the day of seeding, so the data looks current whenever it's loaded, and the late deals and overdue follow-ups stay late and overdue. Won and lost deals are placed "so many months ago, on such a day of the month", so no calendar month is skipped.

`backend/accountable/seed/volume.py` fills a separate database with the R42 volumes, to test and try the app at that size. It writes only to a SQLite file of its own, and refuses the app's own database and any Postgres address.

## Known limits

- Times in the sample data are in UTC; the app shows them in the browser's time zone.
