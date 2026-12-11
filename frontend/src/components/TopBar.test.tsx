import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Theme } from "../api/types";
import { THEME_KEY } from "../lib/theme";
import { fakeDevice } from "../test/device";
import { mockApi, renderWithProviders } from "../test/utils";
import { CopilotProvider } from "../copilot/CopilotProvider";
import { TopBar } from "./TopBar";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

beforeEach(() => fakeDevice(false));
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.mocked(toast.error).mockClear();
});

/** A settings endpoint that saves what it's sent, or fails every save when `failing`. */
function settingsApi(initial: Theme, failing = false) {
  let theme = initial;
  return mockApi(({ method, url, body }) => {
    if (url.pathname !== "/api/settings") return undefined;
    if (method === "PUT" && failing) {
      return { status: 500, body: { error: { code: "server_error", message: "The database is busy", fields: {} } } };
    }
    if (method === "PUT") theme = (body as { theme: Theme }).theme;
    return { body: { dashboard_range: "6m", theme } };
  });
}

const renderTopBar = () =>
  renderWithProviders(
    <CopilotProvider>
      <TopBar />
    </CopilotProvider>,
    { path: "/deals", route: "/deals" },
  );

async function openMenu() {
  await userEvent.click(screen.getByRole("button", { name: "Account: Ana Ruiz" }));
  return screen.findByRole("menu");
}

/** The theme choice once the saved theme has loaded and it can be used. */
async function readyChoice(name: string) {
  const menu = await openMenu();
  const choice = within(menu).getByRole("menuitemradio", { name });
  await waitFor(() => expect(choice).not.toHaveAttribute("data-disabled"));
  return choice;
}

const ticked = async () => {
  const menu = await openMenu();
  const choice = within(menu)
    .getAllByRole("menuitemradio")
    .find((c) => c.getAttribute("aria-checked") === "true");
  await userEvent.keyboard("{Escape}");
  return choice?.textContent;
};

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

  it("groups the books sections under Sales, whose menu works from the keyboard (R74)", async () => {
    settingsApi("light");
    renderTopBar();
    const sales = screen.getByRole("button", { name: "Sales" });
    expect(sales).not.toHaveClass("active");
    expect(sales).not.toHaveAttribute("aria-current");
    sales.focus();
    await userEvent.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Quotes", "Invoices", "Products"]);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(sales).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    await screen.findByRole("menu");
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByTestId("elsewhere")).toBeInTheDocument();
  });

  it("puts Bills under Purchases, after Sales (R74, R133)", async () => {
    settingsApi("light");
    renderTopBar();
    const groups = screen.getAllByRole("button", { name: /^(Sales|Purchases)$/ }).map((button) => button.textContent);
    expect(groups).toEqual(["Sales", "Purchases"]);
    screen.getByRole("button", { name: "Purchases" }).focus();
    await userEvent.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Bills"]);
  });

  it("shows Sales as the filled pill while one of its sections is open, and marks the section (R74)", async () => {
    settingsApi("light");
    renderWithProviders(
      <CopilotProvider>
        <TopBar />
      </CopilotProvider>,
      { path: "/products/:id", route: "/products/3" },
    );
    const sales = screen.getByRole("button", { name: "Sales" });
    expect(sales).toHaveClass("active");
    expect(sales).toHaveAttribute("aria-current", "page");
    const nav = screen.getByRole("navigation", { name: "Sections" });
    expect(nav.querySelectorAll("a.active")).toHaveLength(0);
    sales.focus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("menuitem", { name: "Products" })).toHaveAttribute("aria-current", "page");
  });

  it("holds the search box and the user menu, and no dark mode button (R45, R50, R52)", () => {
    settingsApi("light");
    renderTopBar();
    expect(
      screen.getByRole("combobox", { name: "Search organizations, contacts, deals and products" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Account: Ana Ruiz" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Switch to/ })).not.toBeInTheDocument();
  });
});

describe("the Copilot button (R57)", () => {
  it("sits left of the search box, and says it's pressed while the panel is open", async () => {
    settingsApi("light");
    renderTopBar();
    const button = screen.getByRole("button", { name: "Copilot" });
    const search = screen.getByRole("combobox", { name: "Search organizations, contacts, deals and products" });
    expect(button.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveClass("active");
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "false");
  });
});

describe("the theme in the user menu (R45)", () => {
  it("shows the browser's copy until the saved theme loads, and its choices wait", async () => {
    localStorage.setItem(THEME_KEY, "dark");
    const { calls } = mockApi(({ url }) =>
      url.pathname === "/api/settings"
        ? { status: 500, body: { error: { code: "server_error", message: "The server is down", fields: {} } } }
        : undefined,
    );
    renderTopBar();
    await waitFor(() => expect(calls.some((c) => c.path === "/api/settings")).toBe(true));
    const menu = await openMenu();
    const dark = within(menu).getByRole("menuitemradio", { name: "Dark" });
    expect(dark).toBeChecked();
    expect(dark).toHaveAttribute("data-disabled");
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: "Light" }));
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
  });

  it("goes back to the saved theme and says so when the save fails", async () => {
    settingsApi("light", true);
    renderTopBar();
    await userEvent.click(await readyChoice("Dark"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save the theme: The database is busy"));
    expect(await ticked()).toBe("Light");
  });
});

const serverError = () =>
  new Response(JSON.stringify({ error: { code: "server_error", message: "The database is busy", fields: {} } }), {
    status: 500,
  });

/**
 * The settings endpoint, with each save held back until the test lets it through, in the order
 * sent: `held[i]()` lets it succeed, `held[i]("fail")` makes it fail. `goDown()` makes every
 * later read of the settings fail too, as when the server is down.
 */
function heldSaves() {
  const { calls, fetchMock } = settingsApi("light");
  const answer = fetchMock.getMockImplementation()!;
  const held: ((outcome?: "fail") => void)[] = [];
  let down = false;
  fetchMock.mockImplementation((input, init) => {
    if (init?.method === "PUT") {
      return new Promise<Response>((resolve) =>
        held.push((outcome) => resolve(outcome === "fail" ? serverError() : answer(input, init))),
      );
    }
    return down && String(input).includes("/api/settings") ? Promise.resolve(serverError()) : answer(input, init);
  });
  return { calls, held, goDown: () => (down = true) };
}

describe("quick theme choices (R45)", () => {
  it("are saved one at a time, in the order they were made", async () => {
    const { calls, held } = heldSaves();
    const { queryClient } = renderTopBar();
    await userEvent.click(await readyChoice("Dark"));
    await userEvent.click(await readyChoice("System"));
    await waitFor(() => expect(held).toHaveLength(1));
    held[0]();
    await waitFor(() => expect(held).toHaveLength(2));
    held[1]();
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([
      { theme: "dark" },
      { theme: "system" },
    ]);
  });

  it("never show an older choice while a later one is saving", async () => {
    const { held } = heldSaves();
    const { queryClient } = renderTopBar();
    await userEvent.click(await readyChoice("Dark"));
    await userEvent.click(await readyChoice("System"));
    await waitFor(() => expect(held.length).toBeGreaterThan(0));
    held[0]();
    await waitFor(() => expect(queryClient.isMutating()).toBe(1));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(await ticked()).toBe("System");
  });

  it("keep a later choice that is still saving when an earlier one fails", async () => {
    const { held } = heldSaves();
    const { queryClient } = renderTopBar();
    await userEvent.click(await readyChoice("Dark"));
    await userEvent.click(await readyChoice("System"));
    await waitFor(() => expect(held).toHaveLength(1));
    held[0]("fail");
    await waitFor(() => expect(held).toHaveLength(2));
    expect(await ticked()).toBe("System");
    held[1]();
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    expect(await ticked()).toBe("System");
  });

  it("go back to the theme that was saved when they all fail, never to one that wasn't", async () => {
    const { held, goDown } = heldSaves();
    const { queryClient } = renderTopBar();
    await userEvent.click(await readyChoice("Dark"));
    await userEvent.click(await readyChoice("System"));
    goDown();
    await waitFor(() => expect(held).toHaveLength(1));
    held[0]("fail");
    await waitFor(() => expect(held).toHaveLength(2));
    held[1]("fail");
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    expect(queryClient.getQueryData(["settings"])).toEqual({ dashboard_range: "6m", theme: "light" });
  });

  it("go back to an earlier choice that was saved when a later one fails", async () => {
    const { held, goDown } = heldSaves();
    const { queryClient } = renderTopBar();
    await userEvent.click(await readyChoice("Dark"));
    await userEvent.click(await readyChoice("System"));
    goDown();
    await waitFor(() => expect(held).toHaveLength(1));
    held[0]();
    await waitFor(() => expect(held).toHaveLength(2));
    held[1]("fail");
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    expect(queryClient.getQueryData(["settings"])).toEqual({ dashboard_range: "6m", theme: "dark" });
  });
});
