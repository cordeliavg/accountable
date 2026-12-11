import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDevice } from "../test/device";
import { ANA, fakeAuth, SAM, sessionFor } from "../test/fakeAuth";
import { mockApi, renderWithProviders } from "../test/utils";
import { UserMenu } from "./UserMenu";

beforeEach(() => fakeDevice(false));
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

function settingsApi(theme = "system") {
  return mockApi(({ method, url, body }) => {
    if (url.pathname !== "/api/settings") return undefined;
    if (method === "PUT") theme = (body as { theme: string }).theme;
    return { body: { dashboard_range: "6m", theme } };
  });
}

async function openMenu(name = "Account: Ana Ruiz") {
  await userEvent.click(screen.getByRole("button", { name }));
  return screen.findByRole("menu");
}

describe("the user menu (R50)", () => {
  it("is a round button with the person's initials, labelled with their name", () => {
    settingsApi();
    renderWithProviders(<UserMenu />);
    const button = screen.getByRole("button", { name: "Account: Ana Ruiz" });
    expect(button).toHaveTextContent("AR");
    expect(button).toHaveAttribute("title", "Account: Ana Ruiz");
  });

  it("holds the name and email, the three themes with the current one ticked, the four Accounting pages, Company settings, and Sign out", async () => {
    settingsApi("dark");
    renderWithProviders(<UserMenu />);
    const menu = await openMenu();
    expect(menu).toHaveTextContent("Ana Ruiz");
    expect(menu).toHaveTextContent("ana@example.com");
    expect(within(menu).getByText("Theme")).toBeInTheDocument();
    const choices = within(menu).getAllByRole("menuitemradio");
    expect(choices.map((c) => c.textContent)).toEqual(["Light", "Dark", "System"]);
    await waitFor(() => expect(within(menu).getByRole("menuitemradio", { name: "Dark" })).toBeChecked());
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Profit and loss", "Balance sheet", "Journal", "Aged balances", "Company settings", "Sign out"]);
  });

  it("groups the four Accounting pages, in order, and opens one (R128)", async () => {
    settingsApi();
    renderWithProviders(<UserMenu />);
    const menu = await openMenu();
    const group = within(menu).getByText("Accounting").closest("[role=group]") as HTMLElement;
    expect(
      within(group)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Profit and loss", "Balance sheet", "Journal", "Aged balances"]);
    await userEvent.click(within(group).getByRole("menuitem", { name: "Journal" }));
    expect(await screen.findByTestId("elsewhere")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens the company's settings page from Company settings (R76)", async () => {
    settingsApi();
    renderWithProviders(<UserMenu />);
    const menu = await openMenu();
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Company settings" }));
    // renderWithProviders shows "elsewhere" at any address but the one the menu was drawn at.
    expect(await screen.findByTestId("elsewhere")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("shows only the email for someone with no display name", async () => {
    settingsApi();
    renderWithProviders(<UserMenu />, { auth: fakeAuth(sessionFor(SAM)), session: sessionFor(SAM) });
    const button = screen.getByRole("button", { name: "Account: sam@example.com" });
    expect(button).toHaveTextContent("S");
    const menu = await openMenu("Account: sam@example.com");
    expect(menu.querySelector(".usermenu-who")).toHaveTextContent(/^sam@example\.com$/);
  });

  it("applies a theme at once, saves it, and closes", async () => {
    const { calls } = settingsApi("light");
    renderWithProviders(<UserMenu />);
    const menu = await openMenu();
    const dark = within(menu).getByRole("menuitemradio", { name: "Dark" });
    await waitFor(() => expect(dark).not.toHaveAttribute("data-disabled"));
    await userEvent.click(dark);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([{ theme: "dark" }]);
  });

  it("works from the keyboard, and Escape puts focus back on the button", async () => {
    const { calls } = settingsApi("light");
    renderWithProviders(<UserMenu />);
    const button = screen.getByRole("button", { name: "Account: Ana Ruiz" });
    await waitFor(() => expect(calls.some((c) => c.path === "/api/settings")).toBe(true));
    button.focus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await userEvent.keyboard("{ArrowDown}");
    await screen.findByRole("menu");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await waitFor(() =>
      expect(calls.filter((c) => c.method === "PUT").map((c) => c.body)).toEqual([{ theme: "dark" }]),
    );
  });

  it("says when the saved theme couldn't load, and tries again each time it opens", async () => {
    let loads = 0;
    mockApi(({ url }) => {
      if (url.pathname !== "/api/settings") return undefined;
      loads += 1;
      return loads === 1
        ? { status: 500, body: { error: { code: "server_error", message: "Down", fields: {} } } }
        : { body: { dashboard_range: "6m", theme: "dark" } };
    });
    renderWithProviders(<UserMenu />);
    await waitFor(() => expect(loads).toBe(1));
    const menu = await openMenu();
    const dark = within(menu).getByRole("menuitemradio", { name: "Dark" });
    await waitFor(() => expect(dark).not.toHaveAttribute("data-disabled"));
    expect(dark).toHaveAttribute("aria-checked", "true");
    expect(loads).toBe(2);
  });

  it("keeps the themes unavailable, and says why, while the saved theme can't load", async () => {
    mockApi(({ url }) =>
      url.pathname === "/api/settings"
        ? { status: 500, body: { error: { code: "server_error", message: "Down", fields: {} } } }
        : undefined,
    );
    renderWithProviders(<UserMenu />);
    const menu = await openMenu();
    expect(await within(menu).findByText("Couldn't load your theme. Try again in a moment.")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("data-disabled");
  });

  it("signs out", async () => {
    settingsApi();
    const auth = fakeAuth(sessionFor(ANA));
    renderWithProviders(<UserMenu />, { auth });
    const menu = await openMenu();
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Sign out" }));
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });
});
