# Stages and pipeline

Part of the [Accountable spec](../spec.md). Deal stages and their probabilities, the changes a move makes by itself, and the pipeline board.

## Requirements

### Stages, pipeline and automatic changes

- **R23** Each stage has a default probability: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100% and Lost 0%. `GET /api/stages` gives them, and the frontend never works one out itself.
  - Any change of stage sets the deal's probability to the new stage's default.
  - On an open deal, a probability set by hand is kept until the stage changes.
  - In the deal form, changing the stage fills in that stage's default, which the user can still change. Changing the stage back gives back the deal's own probability. If a request changes the stage and sends a probability different from the deal's old one, the typed probability is kept; otherwise the default applies.
  - Won and Lost deals always have 100% and 0%, and the form locks the field.
- **R24** Every change of stage, whether by drag, edit or reopening, adds a stage-change entry ("Moved from Proposal to Negotiation") to the deal's timeline and to the dashboard's recent activity.
- **R25** Moving a deal to Won or Lost sets its close date to today. The date can still be changed, but not removed. A close date typed in the same edit as the move is kept; left blank, it becomes today.
  - A deal created at Won or Lost is treated like a move: no close date means today, Won makes the main contact a customer, and the timeline gets one "Created in Won" (or Lost) entry.
- **R26** Moving a deal to Won makes its main contact a customer if they aren't one already. That adds a status-change entry to the contact's timeline: "Became a customer: [deal] won".
- **R27** Moving a Won or Lost deal back to an open stage keeps its close date, and the contact stays a customer. Its stage and probability change as for any move, and its timeline logs it.
- **R28** The pipeline has six columns in stage order. Each column header shows:
  - the column's deal count;
  - its total value;
  - its expected revenue (each deal's value times its probability).

  Above the board, three boxes show the open deals' count, total value and expected revenue (Won and Lost left out). Every figure updates as soon as a card moves: while the save is on its way, the moved deal counts at its new stage's default probability.
- **R29** Cards can be dragged:
  - to another column, which changes the stage;
  - within a column, which changes the order.

  A card can be dropped anywhere in a column, and it stays where it was dropped after a refresh. A drag starts only after the pointer moves 6px, so a click on a card opens the deal. Dragging also works with the keyboard: Space to pick up, the arrow keys to move, Space to drop, Escape to cancel. Enter opens the deal.
- **R30** Each open column has an "Add deal" button. It opens the deal form with that stage set, and the new card goes to the top of the column.
- **R31** If a deal's stage changes through its edit form, the deal goes to the top of its new column.
- **R32** If saving a drag fails, the card goes back to where it was and an error message says why.
- **R43** The board has a search box that shows only the cards whose deal name, organization or main contact match, ignoring case and accents. The column and board totals still count every deal.
- **R44** The open columns hold every open deal. The Won and Lost columns hold the deals closed in the last 90 days, say so ("Closed in the last 90 days"), and end with "View all in Deals", which opens the Deals table filtered to that stage. Every column draws its first 50 cards, with "Show 50 more" for the rest; its totals still count every deal it holds. A card dragged or dropped past a column's first 50 stays drawn.

## Screen

- **Pipeline.**
  - **Header row:** the page title, then three small panel-colored boxes for Open deals, Total value and Expected revenue. On the right are the search box and the Add deal button.
  - **Columns:** six soft columns (`--column`, with Won and Lost in `--column-closed`, a step closer to the page color). They scroll sideways if the screen is too narrow.
  - **Column header:** a stage-color dot, the stage name, and the count in a small panel-colored pill. Below that, the Value and Expected figures sit side by side, each with its label above it. Won and Lost show Value only, with "Closed in the last 90 days".
  - **Cards** are panel-colored, white or black by mode, with 14px padding and 10px between cards. Each card shows:
    - the deal name and the organization;
    - the value in mono, with the close date on the same line, or a "Late" badge;
    - a thin probability bar in the stage's color, with "50% likely" and the main contact below it. A late card shows "Was due Nov 20" instead of the contact.

    A late card also has a 2px Raspberry Deep outline. Won and Lost cards leave out the probability bar.
  - **Column foot:** "Show 50 more" when the column holds more cards than it draws, "+ Add deal" at the foot of each open column, and "View all in Deals" under Won and Lost.
  - **Dragging:** a dragged card lifts straight up with a shadow, without tilting. The other cards slide aside to show where it will land. Nothing on the board is ever an empty box: no gap is left once the drag ends, and none is shown when nothing is being dragged.

## Known limits

- Expected revenue is rounded to whole cents once per column and once for the board, so a column's figures can differ from the board's by a cent.
