/**
 * Pure functions for the board: moving a card in the cached pipeline so every total
 * changes at once (R28, Risk 11), and finding a dropped card's neighbours.
 */
import type { DealRow, Pipeline, PipelineColumn, StageKey } from "../../api/types";
import { fold } from "../../lib/search";
import { todayIso } from "../../lib/format";
import { isClosed } from "../../lib/stages";

export const expectedCents = (deals: DealRow[]) =>
  Math.floor((deals.reduce((sum, d) => sum + d.value_cents * d.probability, 0) + 50) / 100);

function withTotals(column: PipelineColumn, deals: DealRow[]): PipelineColumn {
  return {
    ...column,
    deals,
    count: deals.length,
    value_cents: deals.reduce((sum, d) => sum + d.value_cents, 0),
    expected_cents: expectedCents(deals),
  };
}

/**
 * The board after moving a deal to `toStage` at `index`, before the server answers.
 * A new stage shows its default probability, and Won or Lost today's date, as the
 * server will set them; the server's answer then replaces this.
 */
export function applyMove(
  pipeline: Pipeline,
  dealId: number,
  toStage: StageKey,
  index: number,
  defaultProbability: (stage: StageKey) => number,
  today: string = todayIso(),
): Pipeline {
  const from = pipeline.columns.find((c) => c.deals.some((d) => d.id === dealId));
  if (!from) return pipeline;
  const deal = from.deals.find((d) => d.id === dealId)!;
  const changed = from.stage !== toStage;
  const moved: DealRow = changed
    ? {
        ...deal,
        stage: toStage,
        probability: defaultProbability(toStage),
        close_date: isClosed(toStage) ? today : deal.close_date,
        late: !isClosed(toStage) && deal.close_date !== null && deal.close_date < today,
      }
    : deal;
  const columns = pipeline.columns.map((column) => {
    let deals = column.deals.filter((d) => d.id !== dealId);
    if (column.stage === toStage) {
      const at = Math.max(0, Math.min(index, deals.length));
      deals = [...deals.slice(0, at), moved, ...deals.slice(at)];
    }
    return column.stage === toStage || column.stage === from.stage ? withTotals(column, deals) : column;
  });
  const open = columns.filter((c) => !c.closed);
  return {
    ...pipeline,
    columns,
    open: {
      count: open.reduce((n, c) => n + c.count, 0),
      value_cents: open.reduce((n, c) => n + c.value_cents, 0),
      expected_cents: expectedCents(open.flatMap((c) => c.deals)),
    },
  };
}

/** The cards just above and below a dropped card, as the move endpoint wants them. */
export function neighbours(ids: number[], dealId: number): { before_id: number | null; after_id: number | null } {
  const i = ids.indexOf(dealId);
  return { before_id: i > 0 ? ids[i - 1] : null, after_id: i >= 0 && i < ids.length - 1 ? ids[i + 1] : null };
}

/** Board search (R43): the deal name, organization or main contact, ignoring case and accents. */
export function matchesSearch(deal: DealRow, query: string): boolean {
  const terms = fold(query).split(" ").filter(Boolean);
  if (terms.length === 0) return true;
  const text = fold([deal.name, deal.organization?.name, deal.main_contact?.name].filter(Boolean).join(" "));
  return terms.every((t) => text.includes(t));
}
