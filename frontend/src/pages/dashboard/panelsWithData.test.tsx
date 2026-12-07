import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { FollowUps } from "./FollowUps";
import { HeroPanel, changeText, greeting } from "./HeroPanel";
import { PipelineStack } from "./PipelineStack";
import { RecentActivity } from "./RecentActivity";
import { RevenueLine } from "./RevenueLine";
import { WonLostBars } from "./WonLostBars";
import { emptyDashboard } from "./fixtures";
import { mockApi } from "../../test/utils";
import type { Dashboard, FollowUp, TimelineEntry } from "../../api/types";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

beforeEach(() => {
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

function show(ui: ReactElement) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("hero panel", () => {
  it("greets by the time of day", () => {
    expect(greeting(new Date(2026, 11, 2, 8))).toBe("Good morning");
    expect(greeting(new Date(2026, 11, 2, 13))).toBe("Good afternoon");
    expect(greeting(new Date(2026, 11, 2, 20))).toBe("Good evening");
  });

  it("names one month in the singular", () => {
    expect(changeText(null, 1).text).toBe("– no previous month to compare");
    expect(changeText(0.2, 1).text).toBe("▲ +20% vs the previous month");
    expect(changeText(0, 6).text).toBe("Same as the previous 6 months");
  });

  it("shows fewer deals won, a flat win rate and one open deal", () => {
    const data: Dashboard = {
      ...emptyDashboard,
      deals_won_change: -3,
      win_rate: 0.5,
      win_rate_change_points: 0.2,
      pipeline: { ...emptyDashboard.pipeline, count: 1, value_cents: 100_000, expected_cents: 10_000 },
    };
    show(<HeroPanel data={data} range="ytd" chart={null} />);
    expect(screen.getByText("Revenue won, this year")).toBeInTheDocument();
    expect(screen.getByText("▼ 3 fewer")).toBeInTheDocument();
    expect(screen.getByText("Same as before")).toBeInTheDocument();
    expect(screen.getByText("1 deal")).toBeInTheDocument();
    expect(screen.getByTestId("win-rate")).toHaveTextContent("50%");
  });

  it("shows more deals won and a better win rate", () => {
    show(
      <HeroPanel
        data={{ ...emptyDashboard, deals_won_change: 0, win_rate_change_points: 7.6 }}
        range="3m"
        chart={null}
      />,
    );
    expect(screen.getByText("Same as before")).toBeInTheDocument();
    expect(screen.getByText("▲ 8 pts")).toBeInTheDocument();
    expect(screen.getByText("0 deals")).toBeInTheDocument();
  });
});

describe("open pipeline (R38)", () => {
  it("draws each stage with value in the bar, and lists every stage's figures", () => {
    const data: Dashboard["pipeline"] = {
      stages: [
        { stage: "new", count: 1, value_cents: 100_000, expected_cents: 10_000, probability: 10 },
        { stage: "qualified", count: 0, value_cents: 0, expected_cents: 0, probability: 25 },
        { stage: "proposal", count: 3, value_cents: 900_000, expected_cents: 450_000, probability: 50 },
        { stage: "negotiation", count: 0, value_cents: 0, expected_cents: 0, probability: 75 },
      ],
      count: 4,
      value_cents: 1_000_000,
      expected_cents: 460_000,
    };
    show(<PipelineStack data={data} />);
    const bar = screen.getByRole("img");
    expect(bar).toHaveAccessibleName(
      "Open pipeline by stage: New $1,000, Qualified $0, Proposal $9,000, Negotiation $0.",
    );
    expect(bar.children).toHaveLength(2);
    expect(bar.children[0]).toHaveAttribute("title", "New: $1,000, 1 deal");
    expect(bar.children[1]).toHaveAttribute("title", "Proposal: $9,000, 3 deals");
    expect(screen.getByText("1 deal · 10%")).toBeInTheDocument();
    expect(screen.getByText("3 deals · 50%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the board" })).toHaveAttribute("href", "/pipeline");
  });
});

const activity = (id: number, extra: Partial<TimelineEntry>): TimelineEntry => ({
  id,
  kind: "note",
  description: `Note ${id}`,
  details: null,
  contact: null,
  deal: null,
  occurred_at: "2026-11-01T10:00:00Z",
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  created_by: null,
  updated_by: null,
  follow_up_date: null,
  follow_up_done: false,
  ...extra,
});

describe("recent activity (R38)", () => {
  it("names the deal and contact of each activity, and writes system entries with their subject", () => {
    show(
      <RecentActivity
        entries={[
          activity(1, {
            kind: "call",
            description: "Pricing call",
            contact: { id: 5, name: "Ana Lopez" },
            deal: { id: 3, name: "Racking", stage: "proposal" },
            created_by: { id: "ana-id", name: "Ana Ruiz" },
          }),
          activity(2, { description: "Loose note" }),
          activity(3, {
            kind: "stage_change",
            description: null,
            details: { from: "new", to: "proposal" },
            deal: { id: 3, name: "Racking", stage: "proposal" },
          }),
        ]}
      />,
    );
    const items = within(screen.getByRole("list", { name: "Recent activity" })).getAllByRole("listitem");
    expect(within(items[0]).getByText("Pricing call")).toBeInTheDocument();
    expect(within(items[0]).getByText("Racking · Ana Lopez")).toBeInTheDocument();
    // R49: who added each entry, after its time.
    expect(items[0].querySelector(".when")).toHaveTextContent(/· Ana Ruiz$/);
    expect(items[1].querySelector(".when")).toHaveTextContent(/· Sample data$/);
    expect(items[1].querySelector(".lt span")).toBeNull();
    expect(within(items[2]).getByText("Racking moved from New to Proposal")).toBeInTheDocument();
    expect(items[2]).toHaveClass("sys");
  });
});

describe("charts with data (R37)", () => {
  const months = [
    { month: "2026-10", revenue_won_cents: 1_000_000, won: 2, lost: 1 },
    { month: "2026-11", revenue_won_cents: 3_000_000, won: 3, lost: 0 },
    { month: "2026-12", revenue_won_cents: 500_000, won: 1, lost: 2 },
  ];

  it("gives the won and lost bars a summary for screen readers", () => {
    show(<WonLostBars months={months} />);
    expect(
      screen.getByText("Deals won and lost by month: Oct 2 won, 1 lost; Nov 3 won, 0 lost; Dec 1 won, 2 lost."),
    ).toBeInTheDocument();
    expect(screen.getByRole("figure", { name: "Deals won and lost by month" })).toBeInTheDocument();
  });

  it("gives the revenue line a summary, and says this month is shown dashed", () => {
    show(<RevenueLine data={{ ...emptyDashboard, today: "2026-12-02", months }} />);
    expect(screen.getByText("Revenue won by month: Oct $10,000, Nov $30,000, Dec $5,000.")).toBeInTheDocument();
    expect(screen.getByText(/December so far, shown dashed/)).toBeInTheDocument();
  });

  it("leaves out the dashed note when the range ended before this month", () => {
    show(<RevenueLine data={{ ...emptyDashboard, today: "2027-02-02", months }} />);
    expect(screen.queryByText(/so far/)).not.toBeInTheDocument();
    expect(screen.getByText("Hover a month for its exact value.")).toBeInTheDocument();
  });
});

const followUp = (id: number, extra: Partial<FollowUp> = {}): FollowUp => ({
  ...activity(id, { description: `Follow-up ${id}`, follow_up_date: "2026-12-10" }),
  overdue: false,
  ...extra,
});

describe("follow-ups (R22, R38)", () => {
  it("links each follow-up to its deal, else its contact", () => {
    show(
      <FollowUps
        items={[
          followUp(1, { deal: { id: 3, name: "Racking", stage: "proposal" }, contact: { id: 5, name: "Ana" } }),
          followUp(2, { contact: { id: 5, name: "Ana" } }),
          followUp(3, { description: null }),
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: "Racking" })).toHaveAttribute("href", "/deals/3");
    expect(screen.getByRole("link", { name: "Ana" })).toHaveAttribute("href", "/contacts/5");
    expect(screen.getByRole("checkbox", { name: "Mark done: follow-up" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Overdue follow-ups" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Due Dec 10")).toHaveLength(3);
  });

  it("marks a follow-up done", async () => {
    const { calls } = mockApi(({ method, url }) =>
      method === "PATCH" && url.pathname === "/api/activities/1" ? { body: {} } : undefined,
    );
    show(<FollowUps items={[followUp(1)]} />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Mark done: Follow-up 1" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Marked done"));
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ follow_up_done: true });
  });

  it("unticks the box and says why when marking done fails", async () => {
    mockApi(({ method }) =>
      method === "PATCH"
        ? { status: 500, body: { error: { code: "server_error", message: "Nothing was saved", fields: {} } } }
        : undefined,
    );
    show(<FollowUps items={[followUp(1, { overdue: true, follow_up_date: "2026-11-20" })]} />);
    const box = screen.getByRole("checkbox", { name: "Mark done: Follow-up 1" });
    await userEvent.click(box);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Nothing was saved"));
    expect(box).not.toBeChecked();
    expect(screen.getByText("Overdue Nov 20")).toBeInTheDocument();
  });
});
