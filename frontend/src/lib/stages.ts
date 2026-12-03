/**
 * Stage colors and display order (Concern 3). Names and default probabilities come
 * from GET /api/stages; the names here are only for drawing before that arrives.
 */

export type StageKey = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";
export type StatusKey = "lead" | "qualified" | "customer";

export const STAGE_ORDER: StageKey[] = ["new", "qualified", "proposal", "negotiation", "won", "lost"];
export const OPEN_STAGES: StageKey[] = ["new", "qualified", "proposal", "negotiation"];

export const STAGE_NAMES: Record<StageKey, string> = {
  new: "New",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

/** The brand color, for chart marks, dots and large fills. */
export const STAGE_COLORS: Record<StageKey, string> = {
  new: "#06D6A0",
  qualified: "#FFC145",
  proposal: "#F78C6B",
  negotiation: "#118AB2",
  won: "#073B4C",
  lost: "#EF476F",
};

/** A deeper shade that passes contrast as text on white (Concern 4). */
export const STAGE_TEXT_COLORS: Record<StageKey, string> = {
  new: "#04785A",
  qualified: "#8F6100",
  proposal: "#B5492A",
  negotiation: "#0C7191",
  won: "#073B4C",
  lost: "#C93357",
};

export const STATUS_NAMES: Record<StatusKey, string> = {
  lead: "Lead",
  qualified: "Qualified",
  customer: "Customer",
};

export function isClosed(stage: StageKey): boolean {
  return stage === "won" || stage === "lost";
}

export function stageName(stage: string | null | undefined): string {
  return stage && stage in STAGE_NAMES ? STAGE_NAMES[stage as StageKey] : "";
}
