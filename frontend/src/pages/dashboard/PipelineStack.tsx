import { Link } from "react-router";
import type { Dashboard } from "../../api/types";
import { formatMoney, formatNumber } from "../../lib/format";
import { STAGE_COLORS, stageName } from "../../lib/stages";

/** The open pipeline now (R38): one stacked bar in stage colors, then each stage's figures. */
export function PipelineStack({ data }: { data: Dashboard["pipeline"] }) {
  const empty = data.count === 0;
  return (
    <section className="panel" aria-labelledby="pipe-title">
      <div className="ph">
        <h2 id="pipe-title">Open pipeline</h2>
        <Link to="/pipeline">Open the board</Link>
      </div>
      {empty ? (
        <p className="emptyline">No open deals. Add one on the board to see the pipeline here.</p>
      ) : (
        <>
          <div
            className="stack"
            role="img"
            aria-label={`Open pipeline by stage: ${data.stages.map((s) => `${stageName(s.stage)} ${formatMoney(s.value_cents)}`).join(", ")}.`}
          >
            {data.stages
              .filter((s) => s.value_cents > 0)
              .map((s) => (
                <div
                  key={s.stage}
                  style={{ flex: s.value_cents, background: STAGE_COLORS[s.stage] }}
                  title={`${stageName(s.stage)}: ${formatMoney(s.value_cents)}, ${s.count} deal${s.count === 1 ? "" : "s"}`}
                />
              ))}
          </div>
          <div className="plist">
            {data.stages.map((s) => (
              <div className="prow2" key={s.stage}>
                <span className="n">
                  <span className="dot" style={{ background: STAGE_COLORS[s.stage] }} aria-hidden="true" />
                  {stageName(s.stage)}
                </span>
                <span className="v mono">{formatMoney(s.value_cents)}</span>
                <span className="c">
                  {formatNumber(s.count)} deal{s.count === 1 ? "" : "s"} · {s.probability}%
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="ptot2">
        <span>
          Total open<b className="mono">{formatMoney(data.value_cents)}</b>
        </span>
        <span style={{ textAlign: "right" }}>
          Expected revenue<b className="mono">{formatMoney(data.expected_cents)}</b>
        </span>
      </div>
    </section>
  );
}
