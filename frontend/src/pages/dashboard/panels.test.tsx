import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { FollowUps } from "./FollowUps";
import { Funnel } from "./Funnel";
import { HeroPanel, changeText } from "./HeroPanel";
import { PipelineStack } from "./PipelineStack";
import { RecentActivity } from "./RecentActivity";
import { RevenueLine, axisTop, revenuePoints } from "./RevenueLine";
import { WonLostBars } from "./WonLostBars";
import { emptyDashboard } from "./fixtures";
import type { FollowUp } from "../../api/types";

function show(ui: ReactElement) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("dashboard panels with no data (Risk 13)", () => {
  it("the hero shows $0 and a dash for figures it can't work out", () => {
    show(<HeroPanel data={emptyDashboard} range="6m" chart={<RevenueLine data={emptyDashboard} />} />);
    expect(screen.getByTestId("revenue-won")).toHaveTextContent("$0");
    expect(screen.getByTestId("win-rate")).toHaveTextContent("–");
    expect(screen.getByText("– no previous 6 months to compare")).toBeInTheDocument();
    expect(screen.getByText(/No deals won in this range yet/)).toBeInTheDocument();
  });

  it("every other panel has an empty state", () => {
    show(
      <>
        <PipelineStack data={emptyDashboard.pipeline} />
        <Funnel steps={emptyDashboard.funnel} />
        <WonLostBars months={emptyDashboard.months} />
        <FollowUps items={[]} />
        <RecentActivity entries={[]} />
      </>,
    );
    expect(screen.getByText(/No open deals/)).toBeInTheDocument();
    expect(screen.getByText("No deals were created in this range.")).toBeInTheDocument();
    expect(screen.getByText("No deals were won or lost in this range.")).toBeInTheDocument();
    expect(screen.getByText(/No follow-ups waiting/)).toBeInTheDocument();
    expect(screen.getByText(/Nothing yet/)).toBeInTheDocument();
  });

  it("a funnel step that can't be worked out shows a dash", () => {
    show(
      <Funnel
        steps={[
          { stage: "new", count: 1, value_cents: 100, carried_on: null },
          { stage: "qualified", count: 0, value_cents: 0, carried_on: 0 },
          { stage: "proposal", count: 0, value_cents: 0, carried_on: null },
          { stage: "negotiation", count: 0, value_cents: 0, carried_on: null },
          { stage: "won", count: 0, value_cents: 0, carried_on: null },
        ]}
      />,
    );
    expect(screen.getByText("0% carried on")).toBeInTheDocument();
    expect(screen.getAllByText("–")).toHaveLength(3);
  });
});

describe("dashboard figures", () => {
  it("writes the change from the previous period", () => {
    expect(changeText(0.51, 6)).toEqual({ text: "▲ +51% vs the previous 6 months", tone: "up" });
    expect(changeText(-0.12, 3)).toEqual({ text: "▼ −12% vs the previous 3 months", tone: "down" });
    expect(changeText(0, 1).text).toBe("Same as the previous month");
  });

  it("draws this month dashed, joined to last month (Risk 22)", () => {
    const points = revenuePoints(
      [
        { month: "2026-10", revenue_won_cents: 100, won: 1, lost: 0 },
        { month: "2026-11", revenue_won_cents: 200, won: 1, lost: 0 },
        { month: "2026-12", revenue_won_cents: 50, won: 1, lost: 0 },
      ],
      "2026-12-02",
    );
    expect(points.map((p) => p.past)).toEqual([1, 2, null]);
    expect(points.map((p) => p.current)).toEqual([null, 2, 0.5]);
  });

  it("shows the first 8 follow-ups with Show all", () => {
    const items: FollowUp[] = Array.from({ length: 11 }, (_, i) => ({
      id: i + 1,
      kind: "call",
      description: `Follow-up ${i + 1}`,
      details: null,
      contact: { id: 1, name: "Ana" },
      deal: null,
      occurred_at: "2026-11-01T10:00:00Z",
      created_at: "2026-11-01T10:00:00Z",
      updated_at: "2026-11-01T10:00:00Z",
      created_by: null,
      updated_by: null,
      follow_up_date: i < 5 ? "2026-11-20" : "2026-12-10",
      follow_up_done: false,
      overdue: i < 5,
    }));
    show(<FollowUps items={items} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(8);
    expect(screen.getByRole("list", { name: "Overdue follow-ups" }).children).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Show all (11)" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(11);
    expect(screen.getByRole("button", { name: "Show fewer" })).toHaveAttribute("aria-expanded", "true");
  });
});

describe("revenue chart axis, as in the chosen mockup", () => {
  it("tops out 10% above the best month, rounded so the 4 steps are round", () => {
    expect(axisTop(123_400)).toBe(200_000); // steps of $50K, not $35K
    expect(axisTop(131_400)).toBe(200_000);
    expect(axisTop(80_000)).toBe(100_000);
    expect(axisTop(20_000)).toBe(25_000);
    expect(axisTop(0)).toBe(1);
  });
});
