import { describe, expect, it } from "vitest";
import {
  MISSING,
  centsToDollars,
  dollarsToCents,
  formatDate,
  formatDateTime,
  formatMoney,
  formatPercent,
  formatShortDate,
  formatShortMoney,
  formatWhen,
  todayIso,
} from "./format";

describe("format (R40, Risk 13)", () => {
  it("writes dates", () => {
    expect(formatDate("2026-12-02")).toBe("Dec 2, 2026");
    expect(formatShortDate("2026-11-20")).toBe("Nov 20");
  });

  it("reads a date as a calendar day, not UTC midnight", () => {
    expect(formatDate("2026-01-01")).toBe("Jan 1, 2026");
  });

  it("writes dates and times in local time", () => {
    const local = new Date(2026, 11, 2, 15, 30).toISOString();
    expect(formatDateTime(local)).toBe("Dec 2, 2026, 3:30 PM");
  });

  it("writes money with cents on record pages and whole dollars in tables", () => {
    expect(formatMoney(123456750, { cents: true })).toBe("$1,234,567.50");
    expect(formatMoney(123456700)).toBe("$1,234,567");
    expect(formatMoney(0)).toBe("$0");
  });

  it("writes short money for charts and tiles", () => {
    expect(formatShortMoney(123456750)).toBe("$1.2M");
    expect(formatShortMoney(18600000)).toBe("$186K");
  });

  it("writes percentages", () => {
    expect(formatPercent(0.25)).toBe("25%");
    expect(formatPercent(0.6667)).toBe("67%");
  });

  it("shows a dash for a missing figure", () => {
    expect(MISSING).toBe("–");
    expect(formatPercent(null)).toBe("–");
    expect(formatMoney(null)).toBe("–");
    expect(formatShortMoney(undefined)).toBe("–");
    expect(formatDate(null)).toBe("–");
  });

  it("converts dollars typed in a form to cents and back", () => {
    expect(dollarsToCents("1250.5")).toBe(125050);
    expect(dollarsToCents("$1,250.05")).toBe(125005);
    expect(dollarsToCents("0.1")).toBe(10);
    expect(dollarsToCents("12.345")).toBeNull();
    expect(dollarsToCents("-5")).toBeNull();
    expect(dollarsToCents("abc")).toBeNull();
    expect(centsToDollars(125050)).toBe("1250.50");
    expect(centsToDollars(120000)).toBe("1200");
    expect(centsToDollars(5)).toBe("0.05");
  });

  it("says when something happened", () => {
    const now = new Date(2026, 11, 2, 15, 0);
    expect(formatWhen(new Date(2026, 11, 2, 13, 0).toISOString(), now)).toBe("2 hours ago");
    expect(formatWhen(new Date(2026, 11, 2, 14, 50).toISOString(), now)).toBe("10 minutes ago");
    expect(formatWhen(new Date(2026, 11, 2, 10, 15).toISOString(), now)).toBe("Today, 10:15 AM");
    expect(formatWhen(new Date(2026, 11, 1, 9, 0).toISOString(), now)).toBe("Yesterday");
    expect(formatWhen(new Date(2026, 10, 30, 9, 0).toISOString(), now)).toBe("Nov 30");
    expect(formatWhen(new Date(2025, 10, 30, 9, 0).toISOString(), now)).toBe("Nov 30, 2025");
  });

  it("knows today's date in local time", () => {
    expect(todayIso(new Date(2026, 11, 2, 23, 59))).toBe("2026-12-02");
  });
});
