import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard } from "../../api/types";
import { formatMonth } from "../../lib/format";

function TooltipBox({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: { month: string; won: number; lost: number } }[];
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="charttip">
      <b>
        {formatMonth(p.month)} {p.month.slice(0, 4)}
      </b>
      <span>Won: {p.won}</span>
      <span>Lost: {p.lost}</span>
    </div>
  );
}

/** Deals won and lost by month (R37), grouped bars with the won count above each bar. */
export function WonLostBars({ months }: { months: Dashboard["months"] }) {
  const empty = months.every((m) => m.won === 0 && m.lost === 0);
  const points = months.map((m) => ({ ...m, label: formatMonth(m.month) }));
  return (
    <section className="panel" aria-labelledby="wonlost-title">
      <div className="ph">
        <h2 id="wonlost-title">Deals won and lost</h2>
        <div className="legend" aria-hidden="true">
          <span>
            <i style={{ background: "var(--sea-green)" }} />
            Won
          </span>
          <span>
            <i style={{ background: "var(--raspberry)" }} />
            Lost
          </span>
        </div>
      </div>
      {empty ? (
        <p className="emptyline">No deals were won or lost in this range.</p>
      ) : (
        <figure className="chartfig" aria-label="Deals won and lost by month">
          <figcaption className="sr-only">
            Deals won and lost by month: {points.map((p) => `${p.label} ${p.won} won, ${p.lost} lost`).join("; ")}.
          </figcaption>
          <div aria-hidden="true">
            <ResponsiveContainer width="100%" height={234}>
              <BarChart data={points} margin={{ top: 18, right: 8, bottom: 4, left: 0 }} barGap={4}>
                <CartesianGrid vertical={false} stroke="var(--grid)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={{ stroke: "var(--grid)" }}
                  tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
                />
                <YAxis
                  width={28}
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--ink-muted)", fontSize: 11, fontFamily: "JetBrains Mono" }}
                />
                <Tooltip
                  content={<TooltipBox />}
                  cursor={{ fill: "var(--chart-hover)", stroke: "var(--chart-hover-line)" }}
                />
                <Bar
                  dataKey="won"
                  name="Won"
                  fill="var(--sea-green)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={18}
                  isAnimationActive={false}
                >
                  <LabelList
                    dataKey="won"
                    position="top"
                    style={{ fill: "var(--ink)", fontSize: 10, fontFamily: "JetBrains Mono" }}
                  />
                </Bar>
                <Bar
                  dataKey="lost"
                  name="Lost"
                  fill="var(--raspberry)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={18}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </figure>
      )}
    </section>
  );
}
