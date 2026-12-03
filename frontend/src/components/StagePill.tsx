import { STAGE_COLORS, STAGE_TEXT_COLORS, type StageKey, stageName } from "../lib/stages";

/** A stage as a color dot plus its name, never color alone. */
export function StagePill({ stage }: { stage: StageKey }) {
  return (
    <span className="pill" style={{ background: `${STAGE_COLORS[stage]}17`, color: STAGE_TEXT_COLORS[stage] }}>
      <span className="dot" style={{ background: STAGE_COLORS[stage] }} aria-hidden="true" />
      {stageName(stage)}
    </span>
  );
}

export function StageDot({ stage }: { stage: StageKey }) {
  return <span className="dot" style={{ background: STAGE_COLORS[stage] }} aria-hidden="true" />;
}
