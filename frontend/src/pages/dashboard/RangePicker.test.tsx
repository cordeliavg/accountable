import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardPage } from "../DashboardPage";
import { mockApi, renderWithProviders } from "../../test/utils";
import { emptyDashboard } from "./fixtures";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

afterEach(() => vi.unstubAllGlobals());

describe("RangePicker (R36)", () => {
  it("offers four choices, picks 6 months by default, and saves a new choice", async () => {
    let saved = "6m";
    const { calls } = mockApi(
      ({ method, url, body }) => {
        if (url.pathname !== "/api/settings") return undefined;
        if (method === "PUT") saved = (body as { dashboard_range: string }).dashboard_range;
        return { body: { dashboard_range: saved } };
      },
      ({ url }) =>
        url.pathname === "/api/dashboard"
          ? { body: { ...emptyDashboard, range: url.searchParams.get("range") } }
          : undefined,
    );
    renderWithProviders(<DashboardPage />);
    const group = await screen.findByRole("radiogroup", { name: "Range" });
    const choices = Array.from(group.querySelectorAll("button")).map((b) => b.textContent);
    expect(choices).toEqual(["3 months", "6 months", "12 months", "This year"]);
    expect(screen.getByRole("radio", { name: "6 months" })).toHaveAttribute("aria-checked", "true");

    await userEvent.click(screen.getByRole("radio", { name: "This year" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ dashboard_range: "ytd" });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/dashboard?range=ytd")).toBe(true));
    expect(screen.getByRole("radio", { name: "This year" })).toHaveAttribute("aria-checked", "true");
    expect(await screen.findByText("Revenue won, this year")).toBeInTheDocument();
  });

  it("says so when the choice can't be saved, and goes back to the saved range (review 2026-12-03)", async () => {
    mockApi(
      ({ method, url }) => {
        if (url.pathname !== "/api/settings") return undefined;
        if (method === "PUT")
          return {
            status: 500,
            body: { error: { code: "server_error", message: "The database is busy", fields: {} } },
          };
        return { body: { dashboard_range: "6m" } };
      },
      ({ url }) =>
        url.pathname === "/api/dashboard"
          ? { body: { ...emptyDashboard, range: url.searchParams.get("range") } }
          : undefined,
    );
    renderWithProviders(<DashboardPage />);
    await userEvent.click(await screen.findByRole("radio", { name: "12 months" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save the range: The database is busy"));
    await waitFor(() =>
      expect(screen.getByRole("radio", { name: "6 months" })).toHaveAttribute("aria-checked", "true"),
    );
  });
});
