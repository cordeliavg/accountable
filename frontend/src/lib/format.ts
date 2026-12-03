/**
 * Every date, money and percent format in the app, with Intl and en-US (R40).
 * Money arrives as whole cents. A missing figure shows as "–" (Risk 13).
 */

export const MISSING = "–";
const LOCALE = "en-US";

const dateFormat = new Intl.DateTimeFormat(LOCALE, { month: "short", day: "numeric", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const shortDateFormat = new Intl.DateTimeFormat(LOCALE, { month: "short", day: "numeric" });
const longDateFormat = new Intl.DateTimeFormat(LOCALE, {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat(LOCALE, { hour: "numeric", minute: "2-digit" });
const monthFormat = new Intl.DateTimeFormat(LOCALE, { month: "short" });
const moneyCents = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD" });
const moneyWhole = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const moneyShort = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const percentFormat = new Intl.NumberFormat(LOCALE, { style: "percent", maximumFractionDigits: 0 });
const numberFormat = new Intl.NumberFormat(LOCALE);

/** "2026-12-02" is a calendar date, so it's read in local time, never as UTC midnight. */
export function parseDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Today's date as "2026-12-02", in the computer's own time zone. */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** "Dec 2, 2026" */
export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFormat.format(parseDate(iso)) : MISSING;
}

/** "Dec 2" */
export function formatShortDate(iso: string | null | undefined): string {
  return iso ? shortDateFormat.format(parseDate(iso)) : MISSING;
}

/** "Wednesday, December 2, 2026" */
export function formatLongDate(date: Date): string {
  return longDateFormat.format(date);
}

/** "Dec 2, 2026, 3:30 PM", in local time. */
export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTimeFormat.format(new Date(iso)) : MISSING;
}

/** "Jul" for "2026-07". */
export function formatMonth(yearMonth: string): string {
  return monthFormat.format(parseDate(`${yearMonth}-01`));
}

const longMonthFormat = new Intl.DateTimeFormat("en-US", { month: "long" });

/** "December" for "2026-12". */
export function formatLongMonth(yearMonth: string): string {
  return longMonthFormat.format(parseDate(`${yearMonth}-01`));
}

/** "$1,234,567.50" on record pages; "$1,234,568" in tables and on cards. */
export function formatMoney(cents: number | null | undefined, options: { cents?: boolean } = {}): string {
  if (cents === null || cents === undefined) return MISSING;
  return (options.cents ? moneyCents : moneyWhole).format(cents / 100);
}

/** "$1.2M", for charts and tiles. */
export function formatShortMoney(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return MISSING;
  return moneyShort.format(cents / 100);
}

/** 0.25 is "25%". */
export function formatPercent(fraction: number | null | undefined): string {
  if (fraction === null || fraction === undefined || Number.isNaN(fraction)) return MISSING;
  return percentFormat.format(fraction);
}

/** A whole-number probability: 25 is "25%". */
export function formatProbability(value: number | null | undefined): string {
  return value === null || value === undefined ? MISSING : `${value}%`;
}

export function formatNumber(value: number | null | undefined): string {
  return value === null || value === undefined ? MISSING : numberFormat.format(value);
}

/** Dollars typed in a form, as whole cents, or null if it isn't a valid amount. */
export function dollarsToCents(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** Whole cents as dollars for a form field: 125050 is "1250.50", 120000 is "1200". */
export function centsToDollars(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  const whole = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest ? `${whole}.${String(rest).padStart(2, "0")}` : String(whole);
}

/**
 * When something happened, for activity lists: "2 hours ago", "Today, 10:15 AM",
 * "Yesterday", or "Nov 30" (with the year when it isn't this year).
 */
export function formatWhen(iso: string, now: Date = new Date()): string {
  const when = new Date(iso);
  const minutes = Math.round((now.getTime() - when.getTime()) / 60000);
  if (minutes >= 0 && minutes < 1) return "Just now";
  if (minutes >= 0 && minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  if (minutes >= 0 && minutes < 180) {
    const hours = Math.round(minutes / 60);
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }
  const day = todayIso(when);
  if (day === todayIso(now)) return `Today, ${timeFormat.format(when)}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (day === todayIso(yesterday)) return "Yesterday";
  if (when.getFullYear() === now.getFullYear()) return shortDateFormat.format(when);
  return dateFormat.format(when);
}
