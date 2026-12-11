import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContactsPage } from "./ContactsPage";
import { DealsPage } from "./DealsPage";
import { OrganizationsPage } from "./OrganizationsPage";
import { deal } from "./pipeline/fixtures";
import { mockApi, renderWithProviders } from "../test/utils";

afterEach(() => vi.unstubAllGlobals());

const page = <T,>(items: T[]) => ({ body: { items, total: items.length, page: 1, page_size: 25 } });
const lastGet = (calls: { method: string; path: string }[], prefix: string) =>
  calls.filter((c) => c.method === "GET" && c.path.startsWith(prefix)).at(-1)?.path;

const ORGS = [
  {
    id: 1,
    name: "Acme",
    website: "acme.example",
    industry: "Logistics",
    contacts_count: 3,
    deals_count: 2,
    open_value_cents: 1_250_000,
    created_at: "2026-11-01T10:00:00Z",
  },
  {
    id: 2,
    name: "Bluefin Freight",
    website: null,
    industry: null,
    contacts_count: 0,
    deals_count: 0,
    open_value_cents: 0,
    created_at: "2026-11-02T10:00:00Z",
  },
];

describe("Organizations table (R7, R8, R11)", () => {
  it("lists organizations with their counts and open value, each linking to its page", async () => {
    mockApi(({ url }) => (url.pathname === "/api/organizations" ? page(ORGS) : undefined));
    renderWithProviders(<OrganizationsPage />, { path: "/organizations", route: "/organizations" });
    const table = await screen.findByRole("region", { name: "Organizations" });
    const acme = await within(table).findByRole("link", { name: "Acme" });
    expect(acme).toHaveAttribute("href", "/organizations/1");
    const row = acme.closest("tr")!;
    expect(within(row).getByText("Logistics")).toBeInTheDocument();
    expect(within(row).getByText("acme.example")).toBeInTheDocument();
    expect(within(row).getByText("$12,500")).toBeInTheDocument();
    expect(within(row).getByText("3")).toBeInTheDocument();
  });

  it("keeps the sort in the request it sends", async () => {
    const { calls } = mockApi(({ url }) => (url.pathname === "/api/organizations" ? page(ORGS) : undefined));
    renderWithProviders(<OrganizationsPage />, {
      path: "/organizations",
      route: "/organizations?sort=open_value&order=desc&page=1",
    });
    await screen.findByRole("region", { name: "Organizations" });
    expect(lastGet(calls, "/api/organizations")).toContain("sort=open_value");
    expect(lastGet(calls, "/api/organizations")).toContain("order=desc");
    await userEvent.click(screen.getByRole("button", { name: /Name/ }));
    await waitFor(() => expect(lastGet(calls, "/api/organizations")).toContain("sort=name"));
    expect(lastGet(calls, "/api/organizations")).not.toContain("order=desc");
  });

  it("loads the whole organization before editing it, and opens Add and Delete", async () => {
    const { calls } = mockApi(
      ({ url }) => (url.pathname === "/api/organizations" ? page(ORGS) : undefined),
      ({ url }) =>
        url.pathname === "/api/organizations/1"
          ? {
              body: {
                ...ORGS[0],
                notes: "Prefers email",
                updated_at: "2026-11-01T10:00:00Z",
                contacts: [],
                deals: [],
              },
            }
          : undefined,
      ({ url }) =>
        url.pathname === "/api/organizations/2/links"
          ? {
              body: {
                kind: "organization",
                id: 2,
                name: "Bluefin Freight",
                has_links: false,
                held_by: [],
                groups: { contacts: [], deals: [], activities: [] },
                effects: { all: {}, only: {} },
              },
            }
          : undefined,
    );
    renderWithProviders(<OrganizationsPage />, { path: "/organizations", route: "/organizations" });
    await screen.findByRole("region", { name: "Organizations" });

    await userEvent.click(await screen.findByRole("button", { name: "Edit Acme" }));
    const edit = await screen.findByRole("dialog");
    expect(within(edit).getByLabelText("Notes")).toHaveValue("Prefers email");
    expect(calls.some((c) => c.path === "/api/organizations/1")).toBe(true);
    await userEvent.click(within(edit).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Delete Bluefin Freight" }));
    expect(await screen.findByRole("dialog", { name: "Delete Bluefin Freight?" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getAllByRole("button", { name: "Add organization" })[0]);
    expect(await screen.findByRole("dialog", { name: "Add organization" })).toBeInTheDocument();
  });

  it("shows the empty state with its own Add button", async () => {
    mockApi(({ url }) => (url.pathname === "/api/organizations" ? page([]) : undefined));
    renderWithProviders(<OrganizationsPage />, { path: "/organizations", route: "/organizations" });
    expect(await screen.findByText("No organizations yet")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add organization" })).toHaveLength(2);
  });
});

const CONTACTS = [
  {
    id: 5,
    name: "Ana Lopez",
    email: "ana@acme.example",
    phone: "+1 555 0100",
    job_title: "CTO",
    status: "customer",
    organization: { id: 1, name: "Acme" },
    created_at: "2026-11-01T10:00:00Z",
  },
  {
    id: 6,
    name: "Ben Ortiz",
    email: null,
    phone: null,
    job_title: null,
    status: "lead",
    organization: null,
    created_at: "2026-11-01T10:00:00Z",
  },
];

describe("Contacts table (R7, R8, R11)", () => {
  it("lists contacts with their organization and status", async () => {
    mockApi(({ url }) => (url.pathname === "/api/contacts" ? page(CONTACTS) : undefined));
    renderWithProviders(<ContactsPage />, { path: "/contacts", route: "/contacts" });
    const table = await screen.findByRole("region", { name: "Contacts" });
    expect(await within(table).findByRole("link", { name: "Ana Lopez" })).toHaveAttribute("href", "/contacts/5");
    expect(within(table).getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/1");
    expect(within(table).getByText("No organization")).toBeInTheDocument();
    expect(within(table).getByText("Customer")).toBeInTheDocument();
    expect(within(table).getByText("+1 555 0100")).toBeInTheDocument();
  });

  it("filters by status and clears the filter", async () => {
    const { calls } = mockApi(({ url }) =>
      url.pathname === "/api/contacts"
        ? page(url.searchParams.get("status") === "lead" ? [CONTACTS[1]] : CONTACTS)
        : undefined,
    );
    renderWithProviders(<ContactsPage />, { path: "/contacts", route: "/contacts" });
    await screen.findByRole("region", { name: "Contacts" });
    const group = screen.getByRole("group", { name: "Status" });
    expect(within(group).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(within(group).getByRole("button", { name: "Lead" }));
    await waitFor(() => expect(lastGet(calls, "/api/contacts")).toContain("status=lead"));
    expect(within(group).getByRole("button", { name: "Lead" })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(screen.queryByRole("link", { name: "Ana Lopez" })).not.toBeInTheDocument());
    await userEvent.click(within(group).getByRole("button", { name: "All" }));
    await waitFor(() => expect(lastGet(calls, "/api/contacts")).not.toContain("status="));
  });

  it("offers to clear the filter when nothing matches it", async () => {
    mockApi(({ url }) =>
      url.pathname === "/api/contacts" ? page(url.searchParams.get("status") ? [] : CONTACTS) : undefined,
    );
    renderWithProviders(<ContactsPage />, { path: "/contacts", route: "/contacts?status=customer" });
    expect(await screen.findByText("Nothing matches this filter.")).toBeInTheDocument();
    const clear = screen.getByRole("button", { name: "Show all" });
    await userEvent.click(clear);
    expect(await screen.findByRole("link", { name: "Ana Lopez" })).toBeInTheDocument();
  });

  it("opens the contact form to edit a row, and the delete dialog", async () => {
    mockApi(
      ({ url }) => (url.pathname === "/api/contacts" ? page(CONTACTS) : undefined),
      ({ url }) =>
        url.pathname === "/api/contacts/6/links"
          ? {
              body: {
                kind: "contact",
                id: 6,
                name: "Ben Ortiz",
                has_links: false,
                held_by: [],
                groups: { contacts: [], deals: [], activities: [] },
                effects: { all: {}, only: {} },
              },
            }
          : undefined,
    );
    renderWithProviders(<ContactsPage />, { path: "/contacts", route: "/contacts" });
    await screen.findByRole("region", { name: "Contacts" });
    await userEvent.click(await screen.findByRole("button", { name: "Edit Ana Lopez" }));
    const edit = await screen.findByRole("dialog");
    expect(within(edit).getByLabelText("Name")).toHaveValue("Ana Lopez");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Delete Ben Ortiz" }));
    expect(await screen.findByRole("dialog", { name: "Delete Ben Ortiz?" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByRole("dialog", { name: "Add contact" })).toBeInTheDocument();
  });
});

const DEALS = [
  deal(1, "proposal", 5_800_000, { name: "Warehouse racking upgrade", late: true, close_date: "2026-11-20" }),
  deal(2, "new", 100_000, { name: "Booking site", organization: null, main_contact: null, close_date: null }),
];

describe("Deals table (R7, R8, R11)", () => {
  it("lists deals with stage, value, probability, close date and the Late badge", async () => {
    mockApi(({ url }) => (url.pathname === "/api/deals" ? page(DEALS) : undefined));
    renderWithProviders(<DealsPage />, { path: "/deals", route: "/deals" });
    const table = await screen.findByRole("region", { name: "Deals" });
    const late = (await within(table).findByRole("link", { name: "Warehouse racking upgrade" })).closest("tr")!;
    expect(within(late).getByText("Proposal")).toBeInTheDocument();
    expect(within(late).getByText("$58,000")).toBeInTheDocument();
    expect(within(late).getByText("50%")).toBeInTheDocument();
    expect(within(late).getByText("Late")).toBeInTheDocument();
    expect(within(late).getByRole("link", { name: "Ana Lopez" })).toHaveAttribute("href", "/contacts/2");
    const bare = within(table).getByRole("link", { name: "Booking site" }).closest("tr")!;
    expect(within(bare).getByText("No organization")).toBeInTheDocument();
    expect(within(bare).queryByText("Late")).not.toBeInTheDocument();
  });

  it("filters by stage from the address, as View all in Deals opens it, and from the list", async () => {
    const { calls } = mockApi(({ url }) => (url.pathname === "/api/deals" ? page(DEALS) : undefined));
    renderWithProviders(<DealsPage />, { path: "/deals", route: "/deals?stage=won" });
    await screen.findByRole("region", { name: "Deals" });
    expect(screen.getByLabelText("Stage")).toHaveValue("won");
    expect(lastGet(calls, "/api/deals")).toContain("stage=won");
    await userEvent.selectOptions(screen.getByLabelText("Stage"), "");
    await waitFor(() => expect(lastGet(calls, "/api/deals")).not.toContain("stage="));
    await userEvent.selectOptions(screen.getByLabelText("Stage"), "lost");
    await waitFor(() => expect(lastGet(calls, "/api/deals")).toContain("stage=lost"));
  });

  it("ignores a stage in the address that isn't a stage", async () => {
    const { calls } = mockApi(({ url }) => (url.pathname === "/api/deals" ? page(DEALS) : undefined));
    renderWithProviders(<DealsPage />, { path: "/deals", route: "/deals?stage=bogus&page=0" });
    await screen.findByRole("region", { name: "Deals" });
    expect(screen.getByLabelText("Stage")).toHaveValue("");
    expect(lastGet(calls, "/api/deals")).not.toContain("stage=");
    expect(lastGet(calls, "/api/deals")).toContain("page=1");
  });

  it("opens the deal form to add or edit, and the delete dialog", async () => {
    mockApi(
      ({ url }) => (url.pathname === "/api/deals" ? page(DEALS) : undefined),
      ({ url }) =>
        url.pathname === "/api/deals/2/links"
          ? {
              body: {
                kind: "deal",
                id: 2,
                name: "Booking site",
                has_links: false,
                held_by: [],
                groups: { contacts: [], deals: [], activities: [] },
                effects: { all: {}, only: {} },
              },
            }
          : undefined,
    );
    renderWithProviders(<DealsPage />, { path: "/deals", route: "/deals" });
    await screen.findByRole("region", { name: "Deals" });
    await userEvent.click(await screen.findByRole("button", { name: "Edit Booking site" }));
    const edit = await screen.findByRole("dialog");
    expect(within(edit).getByLabelText("Name")).toHaveValue("Booking site");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Delete Booking site" }));
    expect(await screen.findByRole("dialog", { name: "Delete Booking site?" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal" })).toBeInTheDocument();
  });

  it("says when the deals can't be loaded", async () => {
    mockApi(({ url }) => (url.pathname === "/api/deals" ? { status: 500, body: {} } : undefined));
    renderWithProviders(<DealsPage />, { path: "/deals", route: "/deals" });
    expect(await screen.findByText(/Couldn't load/)).toBeInTheDocument();
  });
});
