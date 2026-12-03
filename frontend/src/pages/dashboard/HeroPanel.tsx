import type { ReactNode } from "react";
import type { Dashboard, RangeKey } from "../../api/types";
import { MISSING, formatLongDate, formatMoney, formatNumber, formatPercent } from "../../lib/format";
import { rangePhrase } from "./RangePicker";

export function greeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function monthsIn(data: Dashboard) {
  return data.months.length;
}

/** "▲ +51% vs the previous 6 months", "▼ −12% …", or "–" when it can't be worked out. */
export function changeText(change: number | null, months: number): { text: string; tone: "up" | "down" | "flat" } {
  if (change === null)
    return { text: `${MISSING} no previous ${months === 1 ? "month" : `${months} months`} to compare`, tone: "flat" };
  const pct = Math.round(change * 100);
  const period = `vs the previous ${months === 1 ? "month" : `${months} months`}`;
  if (pct === 0) return { text: `Same as the previous ${months === 1 ? "month" : `${months} months`}`, tone: "flat" };
  return pct > 0
    ? { text: `▲ +${pct}% ${period}`, tone: "up" }
    : { text: `▼ −${Math.abs(pct)}% ${period}`, tone: "down" };
}

function countChange(n: number) {
  if (n === 0) return { text: "Same as before", tone: "flat" as const };
  return n > 0
    ? { text: `▲ ${n} more`, tone: "up" as const }
    : { text: `▼ ${Math.abs(n)} fewer`, tone: "down" as const };
}

function pointsChange(points: number | null) {
  if (points === null) return { text: MISSING, tone: "flat" as const };
  const rounded = Math.round(points);
  if (rounded === 0) return { text: "Same as before", tone: "flat" as const };
  return rounded > 0
    ? { text: `▲ ${rounded} pts`, tone: "up" as const }
    : { text: `▼ ${Math.abs(rounded)} pts`, tone: "down" as const };
}

function Mini({
  label,
  value,
  sub,
  tone = "flat",
  testId,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: string;
  testId: string;
}) {
  return (
    <div className="mini">
      <span className="l">{label}</span>
      <span className="v mono" data-testid={testId}>
        {value}
      </span>
      <span className={`d ${tone}`}>{sub}</span>
    </div>
  );
}

export function HeroPanel({ data, range, chart }: { data: Dashboard; range: RangeKey; chart: ReactNode }) {
  const revenue = changeText(data.revenue_change, monthsIn(data));
  const won = countChange(data.deals_won_change);
  const rate = pointsChange(data.win_rate_change_points);
  return (
    <section className="panel hero" aria-label="Summary">
      <div>
        <p className="greet">{greeting()}</p>
        <p className="date">{formatLongDate(new Date())}</p>
        <div className="big">
          <span className="l">Revenue won, {rangePhrase(range)}</span>
          <span className="v mono" data-testid="revenue-won">
            {formatMoney(data.revenue_won_cents)}
          </span>
          <span className={`d ${revenue.tone}`}>{revenue.text}</span>
        </div>
        <div className="minis">
          <Mini
            label="Deals won"
            value={formatNumber(data.deals_won)}
            sub={won.text}
            tone={won.tone}
            testId="deals-won"
          />
          <Mini
            label="Win rate"
            value={formatPercent(data.win_rate)}
            sub={rate.text}
            tone={rate.tone}
            testId="win-rate"
          />
          <Mini
            label="Open pipeline"
            value={formatMoney(data.pipeline.value_cents)}
            sub={`${formatNumber(data.pipeline.count)} deal${data.pipeline.count === 1 ? "" : "s"}`}
            testId="open-pipeline"
          />
          <Mini
            label="Expected revenue"
            value={formatMoney(data.pipeline.expected_cents)}
            sub="Value × probability"
            testId="expected-revenue"
          />
        </div>
      </div>
      {chart}
    </section>
  );
}
