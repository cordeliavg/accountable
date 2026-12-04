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

/** The toggle once the saved mode has loaded and it can be used. */
async function readyToggle(name: string) {
  const toggle = await screen.findByRole("button", { name });
  await waitFor(() => expect(toggle).toBeEnabled());
  return toggle;
}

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
    const toggle = await readyToggle("Switch to dark mode");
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
    await userEvent.click(await readyToggle("Switch to light mode"));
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
    const toggle = await readyToggle("Switch to dark mode");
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
    await userEvent.click(await readyToggle("Switch to dark mode"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save the color mode: The database is busy"));
    expect(await screen.findByRole("button", { name: "Switch to dark mode" })).toBeInTheDocument();
  });

  it("changes nothing when clicked before the saved mode is known", async () => {
    const { calls } = mockApi(({ url }) =>
      url.pathname === "/api/settings"
        ? { status: 500, body: { error: { code: "server_error", message: "The server is down", fields: {} } } }
        : undefined,
    );
    renderTopBar();
    const toggle = screen.getByRole("button", { name: "Switch to dark mode" });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/settings")).toBe(true));
    await userEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeDisabled();
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });
});

/** The settings endpoint, with each save held back until the test lets it through, in the order sent. */
function heldSaves() {
  const { calls, fetchMock } = settingsApi("light");
  const answer = fetchMock.getMockImplementation()!;
  const held: (() => void)[] = [];
  fetchMock.mockImplementation((input, init) =>
    init?.method === "PUT"
      ? new Promise<Response>((resolve) => held.push(() => resolve(answer(input, init))))
      : answer(input, init),
  );
  return { calls, held };
}

describe("quick clicks on the toggle (R45)", () => {
  it("are saved one at a time, in the order they were made", async () => {
    const { calls, held } = heldSaves();
    const { queryClient } = renderTopBar();
    await userEvent.click(await readyToggle("Switch to dark mode"));
    await userEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    await waitFor(() => expect(held).toHaveLength(1));
    expect(held).toHaveLength(1);
    held[0]();
    await waitFor(() => expect(held).toHaveLength(2));
    held[1]();
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([
      { color_mode: "dark" },
      { color_mode: "light" },
    ]);
  });

  it("never show an older mode while a later click is saving", async () => {
    const { held } = heldSaves();
    const { queryClient } = renderTopBar();
    await userEvent.click(await readyToggle("Switch to dark mode"));
    await userEvent.click(screen.getByRole("button", { name: "Switch to light mode" }));
    await waitFor(() => expect(held.length).toBeGreaterThan(0));
    held[0]();
    await waitFor(() => expect(queryClient.isMutating()).toBe(1));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeInTheDocument();
  });
});
