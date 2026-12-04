import { STAGE_COLORS, STAGE_TEXT_COLORS, type StageKey, stageName } from "../lib/stages";

/** The stage's color at 9% over whatever is behind the pill, as hex alpha 17 gave before tokens. */
const pillBackground = (stage: StageKey) => `color-mix(in srgb, ${STAGE_COLORS[stage]} 9%, transparent)`;

/** A stage as a color dot plus its name, never color alone. */
export function StagePill({ stage }: { stage: StageKey }) {
  return (
    <span className="pill" style={{ background: pillBackground(stage), color: STAGE_TEXT_COLORS[stage] }}>
      <span className="dot" style={{ background: STAGE_COLORS[stage] }} aria-hidden="true" />
      {stageName(stage)}
    </span>
  );
}

export function StageDot({ stage }: { stage: StageKey }) {
  return <span className="dot" style={{ background: STAGE_COLORS[stage] }} aria-hidden="true" />;
}
