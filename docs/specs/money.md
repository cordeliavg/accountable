# The Money section

Part of the [Accountable spec](../spec.md). The section under the dashboard's own part that answers the money questions: the cash flow's row ([cash flow](cash-flow.md)), what customers owe us, from invoices, and what the business owes its suppliers, from bills.

The code comes from the course's own line of the app (`week2day4-end`), brought in as it is and joined to this app where they meet (see [API](api.md), "Where the books code meets this app"). Its comments still cite the course's numbers, each of which is one here:

| Course                                | Here                         |
| ------------------------------------- | ---------------------------- |
| R221, R222, R223                      | R221, R222, R223             |
| H10, and the dashboard's Money screen | R224                         |
| R225, R226, R227, R228, R229          | R225, R226, R227, R228, R229 |

## Requirements

### Where it sits

- **R224** The Money section sits below the dashboard's own part (R36 to R39), which keeps its figures and charts and still fills the window, so the page scrolls to it. It's designed as a whole and shared by the cash flow, invoices and bills under one heading. The cash flow's full-width row comes first, at its top (R142 to R163). Below it, what customers owe us is on the left, from invoices, and what the business owes its suppliers on the right, from bills, side by side, so the two can be read across. The cash flow's row and each side read their own figures, so one that can't load says so and leaves the others showing, a side in a panel the size of its two. The dashboard's range picker (R36) doesn't change it: its months are always the last 12.

### What customers owe us

- **R221** Invoices give the left side of the dashboard's Money section, below the cash flow's row and beside bills' side ([R224](dashboard.md)). The row counts issued invoices only, never drafts or void ones, and money in it carries its cents, as on invoices. Every figure in it is exact to the cent however large it gets, past the 2^53 cents a browser's numbers hold exactly, as on bills' side (R225).

| Part              | What it shows                                                                                                                                                                                                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owed to us        | What customers still owe, every issued invoice's balance added up, with how many invoices that is                                                                                                                                                                                                                                                             |
| Overdue           | How much of that is overdue, with how many invoices, linking to Invoices showing Overdue                                                                                                                                                                                                                                                                      |
| How late          | What's owed in five groups by days late: Not yet due, 1 to 30 days, 31 to 60 days, 61 to 90 days and Over 90 days, each with its amount and how many invoices. Not yet due includes invoices due today. Each group has its own color, the same five as Aged balances' bars ([R212](aged-balances.md)), whose Customers view splits the same money by customer |
| Payments received | A bar chart of the payments received in each of the last 12 months, including this one, by the date they were paid, with this month marked "so far" as in R37, and this month's total beside last month's above it, as Spending by category has beside it                                                                                                     |

- **R222** Each part has a designed empty state, and nothing divides by zero. With nothing owed, Owed to us and Overdue show $0.00 and 0 invoices, as What we owe does beside them, and "Nothing owed." takes How late's place. With no payments in the 12 months, the figures show $0.00 and "No payments in the last 12 months." takes the chart's place.
- **R223** The row follows today, so invoices move into Overdue, and along the groups, as days pass, and it reads its figures again when the day changes, as the dashboard does.

### What the business owes

- **R225** Bills adds the right side of the dashboard's Money section, beside invoices' side ([R221](money.md)), under the dashboard's own part (R224). Its figures come from the bills area's own route, worked out by the backend with its today, and are read again when the day changes, as the dashboard's are. Every figure in the row uses bills' totals, tax included, and is exact to the cent however large it gets, past the 2^53 cents a browser's numbers hold exactly.
- **R226** **What we owe** is the total of every unpaid bill, overdue ones included, with how many there are, and equals the total of Aged balances' Suppliers view on today ([R204](aged-balances.md#what-is-owed-and-how-late)). **Overdue** is the total of the overdue bills, with how many. Each links to Bills under that filter (R137). With no unpaid bills, both show $0.00.
- **R227** **Due in the next 30 days** is a timeline of the unpaid bills due from today to 30 days from today, both days included, with their total and how many there are beside its heading. Each bill is a bar at its due date, as tall as its total, in its category's color, and bills due on the same day stack. A bill too small to see beside the others is drawn 4px tall, so it can still be seen and pointed at. Overdue bills aren't on it, because Overdue already counts them. Pointing at a bar shows the bill's supplier, number, category and total, for that bill alone, not the whole day. A table behind the chart, for screen readers, lists the bills due, with their due date, supplier, number, category and total. With none due, it says "No bills due in the next 30 days."
- **R228** **Spending by category** shows, for each of the last 12 months including the current one, the total of the bills dated in that month, paid or not, stacked by category, with a category too small to see drawn 4px tall, as on the timeline. A bill counts in the month of its bill date, so a bill dated in a later month isn't on it yet. Months with no bills show as zero, and the current month is marked "so far". Above the chart, as above the payments chart beside it, the heading names this month, such as "Spending in November", with this month's total beside last month's. Pointing at a month shows each category's total and the month's. A legend names the six categories beside their swatches, and goes with the chart when there's nothing to show. A table behind the chart, for screen readers, gives each month's total for each category, and the month's total. With no bills in the 12 months, it says "Spending will show here once you've added bills."
- **R229** At the limits in R42, the Money section's data arrives in under 200ms, as the dashboard's does.

## Screens

The Money section starts 12px below the dashboard's own part, the same gap as between its panels, with the heading "Money" in Instrument Sans at 20/28, semibold. Under it comes the cash flow's row, one full-width panel about 360px tall ([Screens](cash-flow.md)). 12px below that are two columns of equal width, 12px apart: invoices' side on the left and bills' on the right. Each side is two panels, 12px apart, in two rows the sides share, so the panels sit level and the same size across the page:

- **Where things stand, 332px tall:** Owed to us beside What we owe. Each leads with two headline figures, the whole sum and how much of it is overdue, in the same places, then a small heading, How late or Due in the next 30 days, at the same height, over its chart.
- **The last 12 months, 360px tall:** Payments received beside Spending by category. Each is headed with what it counts in this month, such as "Payments received in November", with this month's figure beside last month's, over a chart of the 12 months, and the two charts are laid out alike ([Charts](design.md)).

```
Money
  the cash flow's full-width row comes first, then the two sides
+---------------------------------------------+ +---------------------------------------------+
| Owed to us              Overdue             | | What we owe             Overdue             |
| $48,250.00              $9,120.00           | | $24,310.00              $3,150.00           |
| 14 invoices             5 invoices          | | 9 unpaid bills          3 bills             |
|                                             | |                                             |
| How late                                    | | Due in the next 30 days  $14,200.00 7 bills |
| Not yet due   [==========]   $39,130.00   9 | |   a bar at each due date              $10k  |
| ...                                         | | Today    Nov 12    Nov 19    Nov 26   Dec 3 |
+---------------------------------------------+ +---------------------------------------------+
+---------------------------------------------+ +---------------------------------------------+
| Payments received in November               | | Spending in November    o Software ...      |
| $3,400.00   October $11,250.00              | | $1,240.00   October $18,240.00              |
|   a column a month, in ink           $40k   | |   stacked in category colors        $20k    |
| Dec  Jan  Feb ...            so far  Nov    | | Dec  Jan  Feb ...           so far  Nov     |
+---------------------------------------------+ +---------------------------------------------+
```

A side whose figures haven't arrived holds its place with one panel the height of its two, which says "Couldn't load this." with Try again if the read failed. "Couldn't refresh this, so it may be out of date." sits above a side's panels, and moves both sides down together so the rows stay level. The heading and the cash flow's row fit a 1440 by 900 window once the page is scrolled to them, and so does everything below the cash flow's row.

### Invoices' side

Invoices' side is the left column of the dashboard's Money section, under the cash flow's row ([Screens](cash-flow.md)), with bills' side beside it, built from the same parts so the two read across ([Dashboard](dashboard.md)): Owed to us above, 332px tall, level with What we owe, and Payments received below, 360px tall, level with Spending by category.

```
+---------------------------------------------+
| Owed to us              Overdue             |
| $48,250.00              $9,120.00           |
| 14 invoices             5 invoices          |
|                                             |
| How late                                    |
| Not yet due   [==========]   $39,130.00   9 |
| 1 to 30 days  [==]            $4,800.00   2 |
| 31 to 60 days [=]             $2,320.00   1 |
| 61 to 90 days [=]             $1,000.00   1 |
| Over 90 days  [=]             $1,000.00   1 |
+---------------------------------------------+
+---------------------------------------------+
| Payments received in November               |
| $3,400.00   October $11,250.00              |
|                                      $40k   |
|   a column a month in ink, the last in      |
|   the soft bar color, "so far" above it     |
| Dec  Jan  Feb ...                    Nov    |
+---------------------------------------------+
```

Owed to us and Overdue are figures at the headline size, each with its label above and its count under it in muted ink, and Overdue links to Invoices showing Overdue. Under them, the heading How late, at the label size, sits level with Due in the next 30 days beside it. How late is five rows spread over the rest of the panel, as the timeline beside it fills its own, each with its group's name in ink, a bar sized by amount against the largest group, its amount in JetBrains Mono and its count in muted ink. The five groups go from calm to alarming, Not yet due in Cerulean, 1 to 30 days in Marigold, 31 to 60 days in Coral, 61 to 90 days in Raspberry and Over 90 days in Deep Raspberry ([Visual design](design.md)), the colors Aged balances' bars use, each with its name beside it, so the color never carries the meaning alone. Payments received has the heading "Payments received in November", then this month's total at the headline size beside last month's, "October $11,250.00", in muted ink, as Spending by category beside it does. Its chart is laid out as the spending chart ([Charts](design.md)): a column a month in ink with 4px rounded tops, every month named, the current month in the soft bar color with "so far" above it, a money axis on the right shortened as `$40k`, and a tooltip with the month's total and how many payments.

### Bills' side

Bills' side is the right column of the dashboard's Money section, under the cash flow's row ([Screens](cash-flow.md)), beside invoices' side and built from the same parts, so the two read across ([Dashboard](dashboard.md)): What we owe above, 332px tall, level with Owed to us, and Spending by category below, 360px tall, level with Payments received.

```
+---------------------------------------------+
| What we owe             Overdue             |
| $24,310.00              $3,150.00           |
| 9 unpaid bills          3 bills             |
|                                             |
| Due in the next 30 days  $14,200.00 7 bills |
|                                       $10k  |
|   a bar at each due date, in category       |
|   colors                                    |
| Today    Nov 12    Nov 19    Nov 26   Dec 3 |
+---------------------------------------------+
+---------------------------------------------+
| Spending in November        o Software ...  |
| $1,240.00  October $18,240.00  o Office ... |
|                                      $20k   |
|   stacked columns for 12 months, in         |
|   category colors, "so far" above the last  |
| Dec  Jan  Feb ...                    Nov    |
+---------------------------------------------+
```

The panel leads with What we owe and Overdue, as Owed to us beside it does, with no heading above them. They're headline figures, in JetBrains Mono at the headline figure size, each with its label above and its count below in muted ink, and each a link. The figures are in ink, Overdue included: the label says what it is, so it needs no alert color. Under them, the heading Due in the next 30 days, at the label size, has the total due in JetBrains Mono and how many bills in muted ink at its right, on the same line, level with How late beside it. The timeline's axis starts at "Today" and marks each week, such as Nov 12, with its money axis on the right inside the panel, as wide as the spending chart's below it. Spending by category has the heading "Spending in November", then this month's total at the headline size beside last month's in muted ink, as Payments received beside it does, with the legend at the right of them in three columns of two. The spending chart follows the charts' rules in [Visual design](design.md), laid out as the payments chart beside it.
