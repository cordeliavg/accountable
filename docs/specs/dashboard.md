# Dashboard

Part of the [Accountable spec](../spec.md). The landing page: its range, its figures and charts, and how they are laid out.

## Requirements

### Dashboard

- **R36** The dashboard has a range picker: Last 3 months, Last 6 months, Last 12 months, or This year. The default is Last 6 months, and the choice is remembered for each person (R51). If saving the choice fails, the picker goes back to the saved range and a message says "Couldn't save the range: …". As with the theme, a later choice still saving stays on screen, and the picker never goes back to a range that wasn't saved.
  - "Last N months" means the N calendar months ending with this month.
  - "This year" runs from January to this month.
  - Months and days are the signed-in person's own (R56), not UTC.
- **R37** These figures follow the range:
  - revenue won and deals won (by close date), each with its change from the previous period of the same length;
  - win rate (Won ÷ (Won + Lost) for deals closed in the range), with its change;
  - a line chart of revenue won by month;
  - a bar chart of deals won and lost by month;
  - the funnel: the value of the deals created in the range that reached each stage (Concern 6, Risk 1).
- **R38** These figures are current and ignore the range:
  - open pipeline value, deal count and expected revenue;
  - the pipeline visual;
  - recent activity (the last 10 timeline entries of any kind);
  - follow-ups (every one not yet done, overdue first, then by date). The follow-ups list shows the first 8 with "Show all (N)", which expands the list in place, and each has a "Done" checkbox.
- **R39** Below the dashboard's own part, the Money section shows the cash flow and the money owed both ways ([the Money section](money.md), R224); the range picker doesn't change it. Every dashboard figure matches the data. When the user returns to the dashboard after marking a deal won or adding a follow-up, the dashboard shows the change. Every month in the range is shown, with 0 where nothing happened, and a figure that can't be worked out (such as a win rate with no closed deals) shows "–".

## Screen

- **Dashboard.**
  - **Row 1, a hero panel.** On the left:
    - the greeting in Instrument Serif, in Sea Green Text, and today's date;
    - Revenue won for the range as a large mono figure, with its change from the previous period of the same length;
    - four small figure boxes on the page color: Deals won and Win rate (each with its change), Open pipeline (with its deal count) and Expected revenue.

    On the right, the revenue line chart, with the range picker above it. The range picker is a segmented control, with the chosen range in Sea Green. The current month, still in progress, is drawn dashed. The best month is labelled directly, with a bigger dot. The axis goes up in 4 even steps to 10% above the best month, rounded to 1, 2, 2.5 or 5 × 10ⁿ.
  - **Row 2, three panels of the same height:**
    - Open pipeline: one stacked bar of the open stages in stage colors, with 2px gaps between them, then a list of each stage's value, deal count and probability, then the total open value and the expected revenue.
    - Sales funnel: one bar per stage, centered and narrowing, each showing the stage name and value, with "74% carried on" between them. Won is the ink color with `--on-ink` text, and Negotiation is Cerulean Deep with white text, since Midnight on Cerulean fails contrast.
    - Deals won and lost: grouped bars by month, Sea Green and Raspberry, with a legend and the won count above each bar.
  - **Row 3, two panels:**
    - Follow-ups, in two groups, Overdue and Coming up. Each follow-up has a checkbox, its text, the record it belongs to and a badge: Raspberry Deep "Overdue Nov 27" or a soft Cerulean "Due Dec 3".
    - Recent activity: each entry has an icon, or a stage-color dot for stage changes, then its text, a muted line naming its deal and contact, and when it happened and who added it (R49). System entries are in muted text.
  - Every chart has a legend or direct labels, labels on its axes and a tooltip that gives the exact value. Every panel has an empty state for a database with nothing in it.
  - Charts take their colors from the tokens, so their grid lines, axes, labels and tooltips follow the mode. The series keep their brand colors in both modes.
