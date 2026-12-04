import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TopBar } from "./TopBar";
import { mockApi, renderWithProviders } from "../test/utils";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** A settings endpoint that saves what it's sent, or fails every save when `failing`. */
function settingsApi(initial: "light" | "dark", failing = false) {
  let colorMode = initial;
  return mockApi(({ method, url, body }) => {
    if (url.pathname !== "/api/settings") return undefined;
    if (method === "PUT" && failing) {
      return { status: 500, body: { error: { code: "server_error", message: "The database is busy", fields: {} } } };
    }
    if (method === "PUT") colorMode = (body as { color_mode: "light" | "dark" }).color_mode;
    return { body: { dashboard_range: "6m", color_mode: colorMode } };
  });
}

const renderTopBar = () => renderWithProviders(<TopBar />, { path: "/deals", route: "/deals" });

describe("TopBar", () => {
  it("shows the five sections and marks the current one", () => {
    settingsApi("light");
    renderTopBar();
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const links = Array.from(nav.querySelectorAll("a")).map((a) => a.textContent);
    expect(links).toEqual(["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"]);
    expect(screen.getByRole("link", { name: "Deals" })).toHaveClass("active");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveClass("active");
  });
});

describe("the color mode toggle (R45)", () => {
  it("offers dark mode in light mode, and saves it when clicked", async () => {
    const { calls } = settingsApi("light");
    renderTopBar();
    const toggle = await screen.findByRole("button", { name: "Switch to dark mode" });
    expect(toggle).toHaveAttribute("title", "Switch to dark mode");
    await userEvent.click(toggle);
    expect(await screen.findByRole("button", { name: "Switch to light mode" })).toHaveAttribute(
      "title",
      "Switch to light mode",
    );
    expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ color_mode: "dark" });
  });

  it("offers light mode in dark mode", async () => {
    const { calls } = settingsApi("dark");
    renderTopBar();
    await userEvent.click(await screen.findByRole("button", { name: "Switch to light mode" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PUT")?.body).toEqual({ color_mode: "light" }));
  });

  it("shows the browser's copy while the settings aren't there", () => {
    localStorage.setItem("accountable.colorMode", "dark");
    mockApi();
    renderTopBar();
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toBeInTheDocument();
  });

  it("works from the keyboard", async () => {
    const { calls } = settingsApi("light");
    renderTopBar();
    const toggle = await screen.findByRole("button", { name: "Switch to dark mode" });
    toggle.focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("button", { name: "Switch to light mode" });
    await userEvent.keyboard(" ");
    await screen.findByRole("button", { name: "Switch to dark mode" });
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([
      { color_mode: "dark" },
      { color_mode: "light" },
    ]);
  });

  it("goes back to the saved mode and says so when the save fails", async () => {
    settingsApi("light", true);
    renderTopBar();
    await userEvent.click(await screen.findByRole("button", { name: "Switch to dark mode" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save the color mode: The database is busy"));
    expect(await screen.findByRole("button", { name: "Switch to dark mode" })).toBeInTheDocument();
  });
});
