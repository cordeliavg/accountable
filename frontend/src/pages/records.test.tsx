import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContactPage } from "./ContactPage";
import { DealPage } from "./DealPage";
import { OrganizationPage } from "./OrganizationPage";
import { deal } from "./pipeline/fixtures";
import { mockApi, renderWithProviders } from "../test/utils";
import type { TimelineEntry } from "../api/types";

afterEach(() => vi.unstubAllGlobals());

const NO_LINKS = (kind: string, id: number, name: string) => ({
  body: {
    kind,
    id,
    name,
    has_links: false,
    held_by: [],
    groups: { contacts: [], deals: [], activities: [] },
    effects: { all: {}, only: {} },
  },
});

const ACME = {
  id: 1,
  name: "Acme",
  website: "acme.example",
  industry: "Logistics",
  notes: "Prefers email",
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-20T10:00:00Z",
  created_by: { id: "ana-id", name: "Ana Ruiz" },
  updated_by: { id: "luis-id", name: "Luis Ortega" },
  contacts: [{ id: 5, name: "Ana Lopez", email: "ana@acme.example", job_title: "CTO", status: "customer" }],
  deals: [
    deal(3, "proposal", 5_812_345, { name: "Warehouse racking upgrade", late: true, close_date: "2026-11-20" }),
    deal(4, "new", 100_000, { name: "Booking site", main_contact: null }),
  ],
};

describe("organization page (R16)", () => {
  it("shows its details, contacts and deals with cents", async () => {
    mockApi(({ url }) => (url.pathname === "/api/organizations/1" ? { body: ACME } : undefined));
    renderWithProviders(<OrganizationPage />, { path: "/organizations/:id", route: "/organizations/1" });
    expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Organizations" })).toHaveAttribute("href", "/organizations");
    expect(screen.getByRole("link", { name: "acme.example" })).toHaveAttribute("href", "https://acme.example");
    expect(screen.getByText("Prefers email")).toBeInTheDocument();
    // R49, at the foot of the details panel.
    const details = screen.getByRole("region", { name: "Details" });
    expect(within(details).getByText("Added by Ana Ruiz · Last changed by Luis Ortega")).toBeInTheDocument();
    expect(within(details).getByText("Added").nextElementSibling).toHaveTextContent("Nov 1, 2026");
    const contacts = screen.getByRole("region", { name: "Contacts (1)" });
    expect(within(contacts).getByRole("link", { name: "Ana Lopez" })).toHaveAttribute("href", "/contacts/5");
    expect(within(contacts).getByText("CTO · ana@acme.example")).toBeInTheDocument();
    const deals = screen.getByRole("region", { name: "Deals (2)" });
    expect(within(deals).getByText("$58,123.45")).toBeInTheDocument();
    expect(within(deals).getByText("Late")).toBeInTheDocument();
    expect(within(deals).getByText(/No main contact/)).toBeInTheDocument();
  });

  it("keeps a website that already has its scheme, and says when there are no links", async () => {
    mockApi(({ url }) =>
      url.pathname === "/api/organizations/2"
        ? {
            body: {
              ...ACME,
              id: 2,
              name: "Bluefin Freight",
              website: "http://bluefin.example",
              industry: null,
              notes: null,
              contacts: [],
              deals: [],
            },
          }
        : undefined,
    );
    renderWithProviders(<OrganizationPage />, { path: "/organizations/:id", route: "/organizations/2" });
    expect(await screen.findByRole("link", { name: "http://bluefin.example" })).toHaveAttribute(
      "href",
      "http://bluefin.example",
    );
    expect(screen.getByText("No contacts at Bluefin Freight yet.")).toBeInTheDocument();
    expect(screen.getByText("No deals with Bluefin Freight yet.")).toBeInTheDocument();
  });

  it("opens Edit, Add contact and Add deal, and goes back to the list after a delete", async () => {
    mockApi(
      ({ url }) => (url.pathname === "/api/organizations/1" ? { body: ACME } : undefined),
      ({ url }) => (url.pathname === "/api/organizations/1/links" ? NO_LINKS("organization", 1, "Acme") : undefined),
      ({ method, url }) =>
        method === "POST" && url.pathname === "/api/organizations/1/delete"
          ? { body: { kind: "organization", id: 1, name: "Acme", contacts: 0, deals: 0, activities: 0 } }
          : undefined,
    );
    renderWithProviders(<OrganizationPage />, { path: "/organizations/:id", route: "/organizations/1" });
    await screen.findByRole("heading", { level: 1, name: "Acme" });

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(within(await screen.findByRole("dialog")).getByLabelText("Name")).toHaveValue("Acme");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByRole("dialog", { name: "Add contact" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Acme?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByTestId("elsewhere")).toBeInTheDocument();
  });

  it("says when the organization doesn't exist, and when it can't be loaded", async () => {
    mockApi(({ url }) =>
      url.pathname === "/api/organizations/7" ? { status: 500, body: { error: { message: "Boom" } } } : undefined,
    );
    const first = renderWithProviders(<OrganizationPage />, {
      path: "/organizations/:id",
      route: "/organizations/99",
    });
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(await screen.findByText("This organization doesn't exist")).toBeInTheDocument();
    expect(screen.getByText("It may have been deleted.")).toBeInTheDocument();
    first.unmount();
    renderWithProviders(<OrganizationPage />, { path: "/organizations/:id", route: "/organizations/7" });
    expect(await screen.findByText("Couldn't load this organization")).toBeInTheDocument();
  });
});

const entry = (id: number, extra: Partial<TimelineEntry>): TimelineEntry => ({
  id,
  kind: "note",
  description: `Note ${id}`,
  details: null,
  contact: { id: 5, name: "Ana Lopez" },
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

const ANA = {
  id: 5,
  name: "Ana Lopez",
  email: "ana@acme.example",
  phone: "+1 555 0100",
  job_title: "CTO",
  status: "customer",
  organization: { id: 1, name: "Acme" },
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
  deal_activity: true,
  deals: [deal(3, "proposal", 5_812_345, { name: "Warehouse racking upgrade", late: true })],
  timeline: [
    entry(1, { description: "Called about racking" }),
    entry(2, {
      kind: "call",
      description: "Pricing call",
      deal: { id: 3, name: "Warehouse racking upgrade", stage: "proposal" },
    }),
  ],
};

describe("contact page (R17, R19)", () => {
  it("shows the details, deals and timeline, and hides deal activity on request", async () => {
    const { calls } = mockApi(({ url }) =>
      url.pathname === "/api/contacts/5"
        ? {
            body:
              url.searchParams.get("deal_activity") === "false"
                ? { ...ANA, deal_activity: false, timeline: [ANA.timeline[0]] }
                : ANA,
          }
        : undefined,
    );
    renderWithProviders(<ContactPage />, { path: "/contacts/:id", route: "/contacts/5" });
    expect(await screen.findByRole("heading", { level: 1, name: "Ana Lopez" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ana@acme.example" })).toHaveAttribute("href", "mailto:ana@acme.example");
    const details = screen.getByRole("region", { name: "Details" });
    expect(within(details).getByText("Added").nextElementSibling).toHaveTextContent("Nov 1, 2026");
    expect(screen.getAllByRole("link", { name: "Acme" })[0]).toHaveAttribute("href", "/organizations/1");
    const deals = screen.getByRole("region", { name: "Deals (1)" });
    expect(within(deals).getByText("$58,123.45")).toBeInTheDocument();
    expect(within(deals).getByText("Late")).toBeInTheDocument();
    const timeline = screen.getByRole("list", { name: "Timeline" });
    expect(within(timeline).getByText("Pricing call")).toBeInTheDocument();
    expect(within(timeline).getByRole("link", { name: "Warehouse racking upgrade" })).toHaveAttribute(
      "href",
      "/deals/3",
    );

    await userEvent.click(screen.getByRole("switch"));
    await waitFor(() => expect(calls.some((c) => c.path === "/api/contacts/5?deal_activity=false")).toBe(true));
    await waitFor(() => expect(screen.queryByText("Pricing call")).not.toBeInTheDocument());
    expect(screen.getByText("Called about racking")).toBeInTheDocument();
  });

  it("says when a contact has no organization, deals or timeline", async () => {
    mockApi(({ url }) =>
      url.pathname === "/api/contacts/6"
        ? {
            body: {
              ...ANA,
              id: 6,
              name: "Ben Ortiz",
              email: null,
              phone: null,
              job_title: null,
              status: "lead",
              organization: null,
              deals: [],
              timeline: [],
            },
          }
        : undefined,
    );
    renderWithProviders(<ContactPage />, { path: "/contacts/:id", route: "/contacts/6" });
    expect(await screen.findByRole("heading", { level: 1, name: "Ben Ortiz" })).toBeInTheDocument();
    expect(screen.getByText("No organization")).toBeInTheDocument();
    expect(screen.getByText("Ben Ortiz isn't the main contact on any deal.")).toBeInTheDocument();
    expect(screen.getByText("Nothing logged yet.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("switch"));
    expect(await screen.findByText("Nothing logged outside deals yet.")).toBeInTheDocument();
  });

  it("opens Edit, Log activity and Add deal, and goes back to the list after a delete", async () => {
    mockApi(
      ({ url }) => (url.pathname === "/api/contacts/5" ? { body: ANA } : undefined),
      ({ url }) => (url.pathname === "/api/contacts/5/links" ? NO_LINKS("contact", 5, "Ana Lopez") : undefined),
      ({ method, url }) =>
        method === "POST" && url.pathname === "/api/contacts/5/delete"
          ? { body: { kind: "contact", id: 5, name: "Ana Lopez", contacts: 0, deals: 0, activities: 0 } }
          : undefined,
    );
    renderWithProviders(<ContactPage />, { path: "/contacts/:id", route: "/contacts/5" });
    await screen.findByRole("heading", { level: 1, name: "Ana Lopez" });

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(within(await screen.findByRole("dialog")).getByLabelText("Name")).toHaveValue("Ana Lopez");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByRole("dialog", { name: "Add deal" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Ana Lopez?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByTestId("elsewhere")).toBeInTheDocument();
  });

  it("says when the contact doesn't exist", async () => {
    mockApi();
    renderWithProviders(<ContactPage />, { path: "/contacts/:id", route: "/contacts/99" });
    expect(await screen.findByText("This contact doesn't exist")).toBeInTheDocument();
  });
});

const RACKING = {
  ...deal(3, "proposal", 5_812_345, {
    name: "Warehouse racking upgrade",
    late: true,
    close_date: "2026-11-20",
    main_contact: { id: 5, name: "Ana Lopez" },
  }),
  timeline: [
    entry(1, {
      kind: "stage_change",
      description: null,
      details: { from: "new", to: "proposal" },
      deal: { id: 3, name: "Warehouse racking upgrade", stage: "proposal" },
    }),
  ],
};

describe("deal page (R18)", () => {
  it("shows the details, expected revenue and timeline", async () => {
    mockApi(({ url }) => (url.pathname === "/api/deals/3" ? { body: RACKING } : undefined));
    renderWithProviders(<DealPage />, { path: "/deals/:id", route: "/deals/3" });
    expect(await screen.findByRole("heading", { level: 1, name: "Warehouse racking upgrade" })).toBeInTheDocument();
    expect(screen.getByText("Expected close")).toBeInTheDocument();
    expect(screen.getByText("$58,123.45")).toBeInTheDocument();
    expect(screen.getByText("$29,061.73")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getAllByText("Late").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Ana Lopez" })).toHaveAttribute("href", "/contacts/5");
    expect(screen.getByText("Moved from New to Proposal")).toBeInTheDocument();
    const details = screen.getByRole("region", { name: "Details" });
    expect(within(details).getByText("Added").nextElementSibling).toHaveTextContent("Nov 1, 2026");
  });

  it("names a closed deal's date Closed, and says when it has no organization or contact", async () => {
    mockApi(({ url }) =>
      url.pathname === "/api/deals/4"
        ? {
            body: {
              ...deal(4, "won", 100_000, { name: "Route planning licence", organization: null, main_contact: null }),
              timeline: [],
            },
          }
        : undefined,
    );
    renderWithProviders(<DealPage />, { path: "/deals/:id", route: "/deals/4" });
    expect(await screen.findByText("Closed")).toBeInTheDocument();
    expect(screen.getAllByText("No organization")).toHaveLength(2);
    expect(screen.getByText("No main contact")).toBeInTheDocument();
    expect(screen.getByText("Nothing logged yet.")).toBeInTheDocument();
  });

  it("opens Edit and Log activity, and goes back to the list after a delete", async () => {
    mockApi(
      ({ url }) => (url.pathname === "/api/deals/3" ? { body: RACKING } : undefined),
      ({ url }) =>
        url.pathname === "/api/deals/3/links" ? NO_LINKS("deal", 3, "Warehouse racking upgrade") : undefined,
      ({ method, url }) =>
        method === "POST" && url.pathname === "/api/deals/3/delete"
          ? { body: { kind: "deal", id: 3, name: "Warehouse racking upgrade", contacts: 0, deals: 0, activities: 0 } }
          : undefined,
    );
    renderWithProviders(<DealPage />, { path: "/deals/:id", route: "/deals/3" });
    await screen.findByRole("heading", { level: 1, name: "Warehouse racking upgrade" });

    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(within(await screen.findByRole("dialog")).getByLabelText("Name")).toHaveValue("Warehouse racking upgrade");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Warehouse racking upgrade?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByTestId("elsewhere")).toBeInTheDocument();
  });

  it("says when the deal doesn't exist", async () => {
    mockApi();
    renderWithProviders(<DealPage />, { path: "/deals/:id", route: "/deals/99" });
    expect(await screen.findByText("This deal doesn't exist")).toBeInTheDocument();
  });
});
