import { Fragment } from "react";
import type { Dashboard } from "../../api/types";
import { formatMoney, formatPercent, formatShortMoney } from "../../lib/format";
import { stageName } from "../../lib/stages";

/**
 * Fills and text colors that pass contrast in both modes (Concern 4): the bright fills take
 * Midnight, Cerulean Deep takes white, and Won is the ink color with its own text color.
 */
const FILL: Record<string, { background: string; color: string }> = {
  new: { background: "var(--sea-green)", color: "var(--on-bright)" },
  qualified: { background: "var(--marigold)", color: "var(--on-bright)" },
  proposal: { background: "var(--coral)", color: "var(--on-bright)" },
  negotiation: { background: "var(--cerulean-deep)", color: "var(--on-color)" },
  won: { background: "var(--ink)", color: "var(--on-ink)" },
};

/** The sales funnel (Concern 6, Risk 1): the value of deals created in the range that reached each stage. */
export function Funnel({ steps }: { steps: Dashboard["funnel"] }) {
  const top = steps[0]?.value_cents ?? 0;
  const empty = top === 0;
  return (
    <section className="panel" aria-labelledby="funnel-title">
      <div className="ph">
        <h2 id="funnel-title">Sales funnel</h2>
        <span className="note">Deals created in range</span>
      </div>
      {empty ? (
        <p className="emptyline">No deals were created in this range.</p>
      ) : (
        <div
          className="sfunnel"
          role="img"
          aria-label={`Sales funnel: ${steps
            .map((s) => `${stageName(s.stage)} ${formatMoney(s.value_cents)} from ${s.count} deals`)
            .join(", ")}.`}
        >
          {steps.map((s, i) => (
            <Fragment key={s.stage}>
              {i > 0 ? (
                <span className="fconv">
                  {s.carried_on === null ? "–" : `${formatPercent(s.carried_on)} carried on`}
                </span>
              ) : null}
              <div
                className="fstep"
                style={{ width: `${40 + (60 * s.value_cents) / top}%`, ...FILL[s.stage] }}
                title={`${stageName(s.stage)}: ${formatMoney(s.value_cents)} from ${s.count} deal${s.count === 1 ? "" : "s"}`}
              >
                <span>{stageName(s.stage)}</span>
                <span className="mono">{formatShortMoney(s.value_cents)}</span>
              </div>
            </Fragment>
          ))}
        </div>
      )}
    </section>
  );
}
