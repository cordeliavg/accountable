import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard } from "../../api/types";
import { formatLongMonth, formatMoney, formatMonth, formatShortMoney } from "../../lib/format";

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
      <b>
        {formatMonth(p.month)} {p.month.slice(0, 4)}
      </b>
      <span className="mono">{formatMoney(p.cents)}</span>
      <span>
        {p.won} deal{p.won === 1 ? "" : "s"} won
      </span>
    </div>
  );
}

/** A direct label on the best month, as in mockup D. */
/**
 * The top of the money axis, as in the chosen mockup: 10% above the best month, rounded up
 * to 1, 2, 2.5, 5 or 10 times a power of ten, so the 4 steps are round ($50K, not $35K).
 */
export function axisTop(maxDollars: number): number {
  const target = maxDollars * 1.1;
  if (target <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(target));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= target) return step * power;
  return target;
}

/** The labelled best month gets a bigger dot, as in the mockup. */
function Dot({
  cx,
  cy,
  index,
  peak,
  value,
}: {
  cx?: number;
  cy?: number;
  index?: number;
  peak: number;
  value?: unknown;
}) {
  if (cx === undefined || cy === undefined || value === null || value === undefined) return <g key={index} />;
  return (
    <circle
      key={index}
      cx={cx}
      cy={cy}
      r={index === peak ? 5 : 3.5}
      fill="var(--panel)"
      stroke="var(--sea-green-text)"
      strokeWidth={2}
      strokeDasharray="0"
    />
  );
}

function PeakLabel({
  x,
  y,
  index,
  peak,
  text,
}: {
  x?: number | string;
  y?: number | string;
  index?: number;
  peak: number;
  text: string;
}) {
  if (index !== peak || x === undefined || y === undefined) return <g />;
  return (
    <text
      x={Number(x)}
      y={Number(y) - 12}
      textAnchor="middle"
      fill="var(--ink)"
      fontSize={12}
      fontWeight={600}
      fontFamily="JetBrains Mono"
    >
      {text}
    </text>
  );
}

export function RevenueLine({ data }: { data: Dashboard }) {
  const points = revenuePoints(data.months, data.today);
  const peak = points.reduce((best, p, i) => (p.cents > points[best].cents ? i : best), 0);
  const empty = data.months.every((m) => m.revenue_won_cents === 0);
  const top = axisTop(Math.max(...points.map((p) => p.all)));
  const ticks = [0, 1, 2, 3, 4].map((k) => (top * k) / 4);
  const summary = `Revenue won by month: ${points.map((p) => `${p.label} ${formatMoney(p.cents)}`).join(", ")}.`;
  return (
    <div className="heroChart">
      <figure className="chartfig" aria-label="Revenue won by month">
        <figcaption className="sr-only">{summary}</figcaption>
        {empty ? (
          <div className="chartempty">No deals won in this range yet. Revenue shows here as deals are won.</div>
        ) : (
          <div aria-hidden="true">
            <ResponsiveContainer width="100%" height={315}>
              <ComposedChart data={points} margin={{ top: 24, right: 16, bottom: 4, left: 4 }}>
                <defs>
                  <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--sea-green)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--sea-green)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--grid)" />
                <XAxis
                  dataKey="label"
                  padding={{ left: 14, right: 14 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--grid)" }}
                  tick={{ fill: "var(--ink-muted)", fontSize: 12 }}
                />
                <YAxis
                  domain={[0, top]}
                  ticks={ticks}
                  tickFormatter={(v: number) => formatShortMoney(v * 100)}
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tick={{ fill: "var(--ink-muted)", fontSize: 12, fontFamily: "JetBrains Mono" }}
                />
                <Tooltip content={<TooltipBox />} cursor={{ stroke: "var(--line-strong)", strokeDasharray: "3 3" }} />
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
                  stroke="var(--sea-green-text)"
                  strokeWidth={2}
                  dot={(props: { cx?: number; cy?: number; index?: number; value?: unknown }) => (
                    <Dot {...props} peak={peak} />
                  )}
                  activeDot={{ r: 6, stroke: "var(--panel)" }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                <Line
                  type="linear"
                  dataKey="current"
                  stroke="var(--sea-green-text)"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={(props: { cx?: number; cy?: number; index?: number; value?: unknown }) => (
                    <Dot {...props} peak={peak} />
                  )}
                  activeDot={{ r: 6, stroke: "var(--panel)" }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </figure>
      <span className="note">
        {points.at(-1)?.month === data.today.slice(0, 7)
          ? `${formatLongMonth(data.today.slice(0, 7))} so far, shown dashed. `
          : ""}
        Hover a month for its exact value.
      </span>
    </div>
  );
}
