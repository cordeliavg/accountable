import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardPage } from "./DashboardPage";
import { TopBar } from "../components/TopBar";
import { CopilotProvider } from "../copilot/CopilotProvider";
import { emptyDashboard } from "./dashboard/fixtures";
import { mockApi, renderWithProviders } from "../test/utils";
import type { Dashboard } from "../api/types";

afterEach(() => vi.unstubAllGlobals());

const dashboard: Dashboard = {
  ...emptyDashboard,
  revenue_won_cents: 23_580_000,
  revenue_change: 0.51,
  deals_won: 6,
  deals_won_change: 2,
  win_rate: 0.6,
  win_rate_change_points: -4,
  months: emptyDashboard.months.map((m, i) => ({ ...m, revenue_won_cents: i * 1_000_000, won: i, lost: 1 })),
  pipeline: {
    ...emptyDashboard.pipeline,
    stages: emptyDashboard.pipeline.stages.map((s) => ({ ...s, count: 1, value_cents: 100_000, expected_cents: 1 })),
    count: 4,
    value_cents: 400_000,
    expected_cents: 160_000,
  },
};

describe("Dashboard page (R36-R39)", () => {
  it("loads the saved range, then the dashboard for it", async () => {
    const { calls } = mockApi(
      ({ url }) => (url.pathname === "/api/settings" ? { body: { dashboard_range: "6m" } } : undefined),
      ({ url }) => (url.pathname === "/api/dashboard" ? { body: dashboard } : undefined),
    );
    renderWithProviders(<DashboardPage />);
    expect(screen.getByText("Loading the dashboard…")).toBeInTheDocument();
    expect(await screen.findByTestId("revenue-won")).toHaveTextContent("$235,800");
    expect(calls.some((c) => c.path === "/api/dashboard?range=6m")).toBe(true);
    expect(screen.getByTestId("deals-won")).toHaveTextContent("6");
    expect(screen.getByText("▲ 2 more")).toBeInTheDocument();
    expect(screen.getByText("▼ 4 pts")).toBeInTheDocument();
    expect(screen.getByTestId("open-pipeline")).toHaveTextContent("$4,000");
    expect(screen.getByRole("heading", { name: "Open pipeline" })).toBeInTheDocument();
  });

  it("saves a new range and loads the dashboard for it", async () => {
    let saved = "6m";
    const { calls } = mockApi(
      ({ method, url, body }) => {
        if (url.pathname !== "/api/settings") return undefined;
        if (method === "PUT") saved = (body as { dashboard_range: string }).dashboard_range;
        return { body: { dashboard_range: saved } };
      },
      ({ url }) => (url.pathname === "/api/dashboard" ? { body: dashboard } : undefined),
    );
    renderWithProviders(<DashboardPage />);
    await screen.findByTestId("revenue-won");
    const picker = screen.getByRole("radiogroup");
    await userEvent.click(within(picker).getByRole("radio", { name: /12/ }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT" && c.path === "/api/settings")).toBe(true));
    await waitFor(() => expect(calls.some((c) => c.path === "/api/dashboard?range=12m")).toBe(true));
  });

  it("keeps the theme while a new range saves (R45, R51, plan Risk 3)", async () => {
    const { fetchMock } = mockApi(
      ({ url }) => (url.pathname === "/api/settings" ? { body: { dashboard_range: "6m", theme: "dark" } } : undefined),
      ({ url }) => (url.pathname === "/api/dashboard" ? { body: dashboard } : undefined),
    );
    // The range save never answers, so the screen shows only what the save itself put in the cache.
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((input, init) =>
      init?.method === "PUT" ? new Promise(() => {}) : answer(input, init),
    );
    renderWithProviders(
      <CopilotProvider>
        <TopBar />
        <DashboardPage />
      </CopilotProvider>,
    );
    await screen.findByTestId("revenue-won");
    await userEvent.click(within(screen.getByRole("radiogroup")).getByRole("radio", { name: /12/ }));
    await waitFor(() => expect(screen.getByRole("radio", { name: /12/ })).toHaveAttribute("aria-checked", "true"));
    await userEvent.click(screen.getByRole("button", { name: "Account: Ana Ruiz" }));
    expect(within(await screen.findByRole("menu")).getByRole("menuitemradio", { name: "Dark" })).toBeChecked();
  });

  it("says when the dashboard can't be loaded", async () => {
    mockApi(
      ({ url }) => (url.pathname === "/api/settings" ? { body: { dashboard_range: "3m" } } : undefined),
      ({ url }) => (url.pathname === "/api/dashboard" ? { status: 500, body: {} } : undefined),
    );
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the dashboard");
  });
});
