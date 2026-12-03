import { formatMoney, formatShortMoney } from "../lib/format";

/** An amount in mono with tabular figures. Whole dollars by default; `cents` on record pages. */
export function Money({
  cents,
  withCents,
  short,
}: {
  cents: number | null | undefined;
  withCents?: boolean;
  short?: boolean;
}) {
  return <span className="mono">{short ? formatShortMoney(cents) : formatMoney(cents, { cents: withCents })}</span>;
}
