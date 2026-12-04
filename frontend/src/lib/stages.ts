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

/** The brand color, for chart marks, dots and large fills, as a token (spec section 5). */
export const STAGE_COLORS: Record<StageKey, string> = {
  new: "var(--sea-green)",
  qualified: "var(--marigold)",
  proposal: "var(--coral)",
  negotiation: "var(--cerulean)",
  won: "var(--ink)",
  lost: "var(--raspberry)",
};

/** The shade that passes contrast as text on a panel, in either mode (Concern 4). */
export const STAGE_TEXT_COLORS: Record<StageKey, string> = {
  new: "var(--sea-green-text)",
  qualified: "var(--marigold-text)",
  proposal: "var(--coral-text)",
  negotiation: "var(--cerulean-text)",
  won: "var(--ink)",
  lost: "var(--raspberry-text)",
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
