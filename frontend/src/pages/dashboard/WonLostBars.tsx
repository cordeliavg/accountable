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
            <i style={{ background: "#06D6A0" }} />
            Won
          </span>
          <span>
            <i style={{ background: "#EF476F" }} />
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
                <CartesianGrid vertical={false} stroke="#E3EAEC" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={{ stroke: "#E3EAEC" }}
                  tick={{ fill: "#4F6F7A", fontSize: 11 }}
                />
                <YAxis
                  width={28}
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "#4F6F7A", fontSize: 11, fontFamily: "JetBrains Mono" }}
                />
                <Tooltip content={<TooltipBox />} cursor={{ fill: "rgba(7, 59, 76, 0.05)" }} />
                <Bar
                  dataKey="won"
                  name="Won"
                  fill="#06D6A0"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={18}
                  isAnimationActive={false}
                >
                  <LabelList
                    dataKey="won"
                    position="top"
                    style={{ fill: "#073B4C", fontSize: 10, fontFamily: "JetBrains Mono" }}
                  />
                </Bar>
                <Bar
                  dataKey="lost"
                  name="Lost"
                  fill="#EF476F"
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
