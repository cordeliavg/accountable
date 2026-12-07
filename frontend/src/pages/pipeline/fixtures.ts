import type { DealRow, Pipeline, PipelineColumn, StageKey } from "../../api/types";

const NAMES: Record<StageKey, string> = {
  new: "New",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};
const PROB: Record<StageKey, number> = { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 };

export function deal(id: number, stage: StageKey, value: number, extra: Partial<DealRow> = {}): DealRow {
  return {
    id,
    name: `Deal ${id}`,
    organization: { id: 1, name: "Acme" },
    main_contact: { id: 2, name: "Ana Lopez" },
    stage,
    value_cents: value,
    probability: PROB[stage],
    close_date: "2027-01-15",
    late: false,
    position: id,
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-01T10:00:00Z",
    created_by: null,
    updated_by: null,
    ...extra,
  };
}

export function pipelineOf(deals: DealRow[]): Pipeline {
  const columns: PipelineColumn[] = (Object.keys(NAMES) as StageKey[]).map((stage) => {
    const list = deals.filter((d) => d.stage === stage);
    return {
      stage,
      name: NAMES[stage],
      probability: PROB[stage],
      closed: stage === "won" || stage === "lost",
      count: list.length,
      value_cents: list.reduce((n, d) => n + d.value_cents, 0),
      expected_cents: Math.floor((list.reduce((n, d) => n + d.value_cents * d.probability, 0) + 50) / 100),
      deals: list,
    };
  });
  const open = columns.filter((c) => !c.closed);
  return {
    columns,
    open: {
      count: open.reduce((n, c) => n + c.count, 0),
      value_cents: open.reduce((n, c) => n + c.value_cents, 0),
      expected_cents: Math.floor(
        (open.flatMap((c) => c.deals).reduce((n, d) => n + d.value_cents * d.probability, 0) + 50) / 100,
      ),
    },
    closed_since: "2026-09-03",
  };
}
