import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard } from "../../api/types";
import { formatMoney, formatMonth, formatShortMoney } from "../../lib/format";

interface Point {
  label: string;
  month: string;
  cents: number;
  won: number;
  all: number;
  past: number | null;
  current: number | null;
}

/**
 * Revenue won by month (R37). This month is still in progress, so it's drawn dashed:
 * two series share last month's point, one solid and one dashed (Risk 22).
 */
export function revenuePoints(months: Dashboard["months"], today: string): Point[] {
  const thisMonth = today.slice(0, 7);
  const last = months.length - 1;
  const inProgress = months[last]?.month === thisMonth;
  return months.map((m, i) => {
    const dollars = m.revenue_won_cents / 100;
    return {
      label: formatMonth(m.month),
      month: m.month,
      cents: m.revenue_won_cents,
      won: m.won,
      all: dollars,
      past: inProgress && i === last ? null : dollars,
      current: inProgress && i >= last - 1 ? dollars : null,
    };
  });
}

function TooltipBox({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="charttip">
      <b>{formatMonth(p.month)} {p.month.slice(0, 4)}</b>
      <span className="mono">{formatMoney(p.cents)}</span>
      <span>
        {p.won} deal{p.won === 1 ? "" : "s"} won
      </span>
    </div>
  );
}

/** A direct label on the best month, as in mockup D. */
function PeakLabel({ x, y, index, peak, text }: { x?: number | string; y?: number | string; index?: number; peak: number; text: string }) {
  if (index !== peak || x === undefined || y === undefined) return <g />;
  return (
    <text x={Number(x)} y={Number(y) - 12} textAnchor="middle" fill="#073B4C" fontSize={12} fontWeight={600} fontFamily="JetBrains Mono">
      {text}
    </text>
  );
}

export function RevenueLine({ data }: { data: Dashboard }) {
  const points = revenuePoints(data.months, data.today);
  const peak = points.reduce((best, p, i) => (p.cents > points[best].cents ? i : best), 0);
  const empty = data.months.every((m) => m.revenue_won_cents === 0);
  const summary = `Revenue won by month: ${points.map((p) => `${p.label} ${formatMoney(p.cents)}`).join(", ")}.`;
  return (
    <div className="heroChart">
      <figure className="chartfig" aria-label="Revenue won by month">
        <figcaption className="sr-only">{summary}</figcaption>
        {empty ? (
          <div className="chartempty">No deals won in this range yet. Revenue shows here as deals are won.</div>
        ) : (
          <div aria-hidden="true">
            <ResponsiveContainer width="100%" height={270}>
              <ComposedChart data={points} margin={{ top: 24, right: 16, bottom: 4, left: 4 }}>
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06D6A0" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#06D6A0" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#E3EAEC" />
                <XAxis dataKey="label" padding={{ left: 14, right: 14 }} tickLine={false} axisLine={{ stroke: "#E3EAEC" }} tick={{ fill: "#4F6F7A", fontSize: 12 }} />
                <YAxis
                  tickFormatter={(v: number) => formatShortMoney(v * 100)}
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tick={{ fill: "#4F6F7A", fontSize: 12, fontFamily: "JetBrains Mono" }}
                />
                <Tooltip content={<TooltipBox />} cursor={{ stroke: "#9FB3BA", strokeDasharray: "3 3" }} />
                <Area
                  type="linear"
                  dataKey="all"
                  stroke="none"
                  fill="url(#revenueFill)"
                  isAnimationActive={false}
                  activeDot={false}
                  label={(props: { x?: number | string; y?: number | string; index?: number }) => (
                    <PeakLabel {...props} peak={peak} text={formatShortMoney(points[peak]?.cents)} />
                  )}
                />
                <Line
                  type="linear"
                  dataKey="past"
                  stroke="#04785A"
                  strokeWidth={2}
                  dot={{ r: 4, fill: "#fff", stroke: "#04785A", strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                <Line
                  type="linear"
                  dataKey="current"
                  stroke="#04785A"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 4, fill: "#fff", stroke: "#04785A", strokeWidth: 2, strokeDasharray: "0" }}
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </figure>
      <span className="note">
        {points.at(-1)?.month === data.today.slice(0, 7) ? `${points.at(-1)?.label} so far, shown dashed. ` : ""}Hover a month for its exact value.
      </span>
    </div>
  );
}
