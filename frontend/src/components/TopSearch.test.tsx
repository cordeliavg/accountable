import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SearchResults } from "../api/search";
import { mockApi, renderWithProviders } from "../test/utils";
import { TopSearch } from "./TopSearch";

afterEach(() => vi.unstubAllGlobals());

const RESULTS: SearchResults = {
  organizations: {
    items: Array.from({ length: 5 }, (_, i) => ({ id: i + 1, name: `Acme ${i + 1}`, industry: "Logistics" })),
    total: 12,
  },
  contacts: { items: [{ id: 7, name: "Ana Acme", organization: { id: 1, name: "Acme 1" } }], total: 1 },
  deals: {
    items: [{ id: 3, name: "Acme racking", stage: "proposal", organization: { id: 1, name: "Acme 1" } }],
    total: 1,
  },
  products: { items: [{ id: 4, name: "Acme kiosk", unit_price_cents: 114999 }], total: 1 },
};
const NONE: SearchResults = {
  organizations: { items: [], total: 0 },
  contacts: { items: [], total: 0 },
  deals: { items: [], total: 0 },
  products: { items: [], total: 0 },
};

function answering(results: (q: string) => SearchResults) {
  return mockApi(({ url }) =>
    url.pathname === "/api/search" ? { body: results(url.searchParams.get("q") ?? "") } : undefined,
  );
}

const box = () => screen.getByRole("combobox", { name: "Search organizations, contacts, deals and products" });

describe("the top-bar search (R52)", () => {
  it("shows the four groups, with how many each shows when there are more", async () => {
    answering(() => RESULTS);
    renderWithProviders(<TopSearch />);
    expect(box()).toHaveAttribute("placeholder", "Search");
    await userEvent.type(box(), "acme");
    const list = await screen.findByRole("listbox", { name: "Search results" });
    expect(box()).toHaveAttribute("aria-expanded", "true");
    const organizations = within(list).getByRole("group", { name: /Organizations/ });
    expect(organizations).toHaveTextContent("5 of 12");
    expect(within(organizations).getAllByRole("option")).toHaveLength(5);
    expect(within(organizations).getAllByRole("option")[0]).toHaveTextContent("Acme 1Logistics");
    expect(within(list).getByRole("group", { name: "Contacts" })).toHaveTextContent("Ana AcmeAcme 1");
    expect(within(list).getByRole("group", { name: "Deals" })).toHaveTextContent("Acme racking" + "Acme 1 · Proposal");
    const products = within(list).getByRole("group", { name: "Products" });
    expect(products).toHaveTextContent("Acme kiosk$1,149.99");
    // The unit price with its cents, in JetBrains Mono (R69).
    expect(within(products).getByText("$1,149.99")).toHaveClass("topsearch-price");
    expect(screen.getByText("8 results")).toBeInTheDocument();
  });

  it("leaves out a group with no results, and says when nothing matches", async () => {
    answering((q) => (q === "ana" ? { ...NONE, contacts: RESULTS.contacts } : NONE));
    renderWithProviders(<TopSearch />);
    await userEvent.type(box(), "ana");
    const list = await screen.findByRole("listbox");
    expect(
      within(list)
        .getAllByRole("group")
        .map((g) => g.getAttribute("aria-labelledby")),
    ).toHaveLength(1);
    await userEvent.clear(box());
    await userEvent.type(box(), "zzz");
    expect(await screen.findByText("No organizations, contacts, deals or products match “zzz”.")).toBeInTheDocument();
    expect(screen.getByText("0 results")).toBeInTheDocument();
  });

  it("opens a result reached with the arrow keys and Enter, closing the list and emptying the box", async () => {
    answering(() => RESULTS);
    renderWithProviders(<TopSearch />, { path: "/" });
    await userEvent.type(box(), "acme");
    await screen.findByRole("listbox");
    // Up from none reaches the last result, a product; once more, the deal above it.
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("option", { name: /Acme kiosk/ })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{ArrowUp}");
    const deal = screen.getByRole("option", { name: /Acme racking/ });
    expect(deal).toHaveAttribute("aria-selected", "true");
    expect(box()).toHaveAttribute("aria-activedescendant", deal.id);
    await userEvent.keyboard("{Enter}");
    expect(screen.getByTestId("elsewhere")).toBeInTheDocument();
  });

  it("opens a result that's clicked", async () => {
    answering(() => RESULTS);
    renderWithProviders(<TopSearch />, { path: "/" });
    await userEvent.type(box(), "acme");
    await userEvent.click(await screen.findByRole("option", { name: /Ana Acme/ }));
    expect(screen.getByTestId("elsewhere")).toBeInTheDocument();
  });

  it("closes with Escape, then empties the box with a second Escape", async () => {
    answering(() => RESULTS);
    renderWithProviders(<TopSearch />);
    await userEvent.type(box(), "acme");
    await screen.findByRole("listbox");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(box()).toHaveValue("acme");
    await userEvent.keyboard("{Escape}");
    expect(box()).toHaveValue("");
  });

  it("closes when the person clicks outside it", async () => {
    answering(() => RESULTS);
    renderWithProviders(
      <>
        <TopSearch />
        <button type="button">Elsewhere</button>
      </>,
    );
    await userEvent.type(box(), "acme");
    await screen.findByRole("listbox");
    await userEvent.click(screen.getByRole("button", { name: "Elsewhere" }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("asks nothing and shows no list for an empty box, and waits for a pause in typing", async () => {
    const { calls } = answering(() => RESULTS);
    renderWithProviders(<TopSearch />);
    await userEvent.type(box(), "   ");
    await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
    expect(calls.filter((c) => c.path.startsWith("/api/search"))).toEqual([]);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await userEvent.clear(box());
    await userEvent.type(box(), "acm");
    await screen.findByRole("listbox");
    expect(calls.filter((c) => c.path.startsWith("/api/search")).map((c) => c.path)).toEqual(["/api/search?q=acm"]);
  });

  it("never lets an earlier search's late answer replace a later one", async () => {
    let answerFirst: () => void = () => {};
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const q = new URL(String(input), "http://localhost").searchParams.get("q");
      const body = q === "ac" ? { ...NONE, contacts: RESULTS.contacts } : { ...NONE, deals: RESULTS.deals };
      if (q === "ac") await new Promise<void>((resolve) => (answerFirst = resolve));
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderWithProviders(<TopSearch />);
    await userEvent.type(box(), "ac");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await userEvent.type(box(), "me");
    expect(await screen.findByRole("option", { name: /Acme racking/ })).toBeInTheDocument();
    await act(async () => answerFirst());
    expect(screen.getByRole("option", { name: /Acme racking/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Ana Acme/ })).not.toBeInTheDocument();
  });
});
