import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActivityForm } from "./ActivityForm";
import { ContactForm } from "./ContactForm";
import { DealForm } from "./DealForm";
import { OrganizationForm } from "./OrganizationForm";
import { mockApi, renderWithProviders } from "../../test/utils";

afterEach(() => vi.unstubAllGlobals());

describe("forms (R12-R15, R21, R30, Concern 1, Risk 2)", () => {
  it("shows required-field and email errors beside the field, keeping what was typed", async () => {
    const { calls } = mockApi();
    renderWithProviders(<ContactForm open onOpenChange={() => {}} />);
    const email = await screen.findByLabelText("Email");
    await userEvent.type(email, "ana@nowhere");
    await userEvent.type(screen.getByLabelText("Job title"), "CTO");
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByText("Enter a name")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address, such as name@example.com")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Enter a name");
    expect(email).toHaveValue("ana@nowhere");
    expect(screen.getByLabelText("Job title")).toHaveValue("CTO");
    expect(calls.filter((c) => c.method === "POST")).toEqual([]);
  });

  it("shows the server's errors beside the fields they name", async () => {
    mockApi(({ method, url }) =>
      method === "POST" && url.pathname === "/api/organizations"
        ? {
            status: 422,
            body: {
              error: {
                code: "validation_error",
                message: "Enter a name",
                fields: { website: "That website is too long" },
              },
            },
          }
        : undefined,
    );
    renderWithProviders(<OrganizationForm open onOpenChange={() => {}} />);
    await userEvent.type(screen.getByLabelText("Name"), "Acme");
    await userEvent.type(screen.getByLabelText("Website"), "acme.example");
    await userEvent.click(screen.getByRole("button", { name: "Add organization" }));
    expect(await screen.findByText("That website is too long")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Acme");
  });

  it("sends a new deal with the column's stage and its value in cents", async () => {
    const { calls } = mockApi(({ method, url, body }) =>
      method === "POST" && url.pathname === "/api/deals"
        ? { status: 201, body: { id: 9, ...(body as object) } }
        : undefined,
    );
    const onOpenChange = vi.fn();
    renderWithProviders(<DealForm open onOpenChange={onOpenChange} defaults={{ stage: "proposal" }} />);
    const stage = await screen.findByLabelText("Stage");
    expect(stage).toHaveValue("proposal");
    expect(screen.getByLabelText("Probability (%)")).toHaveValue("50");
    await userEvent.type(screen.getByLabelText("Name"), "Rollout");
    await userEvent.selectOptions(screen.getByLabelText("Organization"), "Acme");
    await userEvent.type(screen.getByLabelText("Value (US dollars)"), "1250.50");
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    const post = calls.find((c) => c.method === "POST");
    expect(post?.body).toEqual({
      name: "Rollout",
      organization_id: 1,
      main_contact_id: null,
      stage: "proposal",
      value_cents: 125050,
      probability: 50,
      close_date: null,
    });
  });

  it("fills the new stage's probability, which stays editable, and locks it for Won and Lost", async () => {
    mockApi();
    renderWithProviders(<DealForm open onOpenChange={() => {}} />);
    const stage = await screen.findByLabelText("Stage");
    const probability = screen.getByLabelText("Probability (%)");
    expect(probability).toHaveValue("10");
    await userEvent.selectOptions(stage, "negotiation");
    expect(probability).toHaveValue("75");
    await userEvent.clear(probability);
    await userEvent.type(probability, "60");
    expect(probability).toHaveValue("60");
    expect(probability).not.toHaveAttribute("readonly");
    await userEvent.selectOptions(stage, "won");
    expect(probability).toHaveValue("100");
    expect(probability).toHaveAttribute("readonly");
    expect(screen.getByText("Won deals are always 100%.")).toBeInTheDocument();
    await userEvent.selectOptions(stage, "lost");
    expect(probability).toHaveValue("0");
  });

  it("keeps the contact a deal was started from when they have no organization", async () => {
    // "Add deal" on the page of a contact with no organization: choosing one mustn't drop them.
    const { calls } = mockApi(({ method, url, body }) =>
      method === "POST" && url.pathname === "/api/deals"
        ? { status: 201, body: { id: 9, ...(body as object) } }
        : undefined,
    );
    const onOpenChange = vi.fn();
    renderWithProviders(
      <DealForm open onOpenChange={onOpenChange} defaults={{ main_contact: { id: 7, name: "Lia Moreno" } }} />,
    );
    const mainContact = await screen.findByLabelText("Main contact");
    expect(mainContact).toHaveValue("7");
    await userEvent.type(screen.getByLabelText("Name"), "Pilot");
    await userEvent.selectOptions(screen.getByLabelText("Organization"), "Acme");
    expect(mainContact).toHaveValue("7");
    await userEvent.type(screen.getByLabelText("Value (US dollars)"), "5000");
    await userEvent.click(screen.getByRole("button", { name: "Add deal" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({ organization_id: 1, main_contact_id: 7 });
  });

  it("asks for an organization for a deal that has none", async () => {
    mockApi();
    const deal = {
      id: 3,
      name: "Orphan",
      organization: null,
      main_contact: null,
      stage: "new" as const,
      value_cents: 1000,
      probability: 10,
      close_date: null,
    };
    renderWithProviders(<DealForm open onOpenChange={() => {}} deal={deal} />);
    expect(await screen.findByText("This deal has no organization. Choose one to save it.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Choose an organization")).toBeInTheDocument();
  });

  const wonDeal = {
    id: 3,
    name: "Closed",
    organization: { id: 1, name: "Acme" },
    main_contact: null,
    stage: "won" as const,
    value_cents: 1000,
    probability: 100,
    close_date: "2026-12-01",
  };

  it("keeps a close date on a Won deal: it can change, but not be removed (review 2026-12-03)", async () => {
    const { calls } = mockApi();
    renderWithProviders(<DealForm open onOpenChange={() => {}} deal={wonDeal} />);
    const closeDate = await screen.findByLabelText("Close date");
    fireEvent.change(closeDate, { target: { value: "" } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter the date it closed")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "PATCH")).toEqual([]);
  });

  it("moves an open deal with no close date to Won without asking for one: the server uses today", async () => {
    const { calls } = mockApi(({ method, url, body }) =>
      method === "PATCH" && url.pathname === "/api/deals/3" ? { body: { ...wonDeal, ...(body as object) } } : undefined,
    );
    const onOpenChange = vi.fn();
    renderWithProviders(
      <DealForm
        open
        onOpenChange={onOpenChange}
        deal={{ ...wonDeal, stage: "new", probability: 10, close_date: null }}
      />,
    );
    await userEvent.selectOptions(await screen.findByLabelText("Stage"), "won");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(calls.find((c) => c.method === "PATCH")?.body).toMatchObject({ stage: "won", close_date: null });
  });

  it("gives back a hand-set probability when the stage goes back to the deal's own (R23)", async () => {
    mockApi();
    renderWithProviders(
      <DealForm
        open
        onOpenChange={() => {}}
        deal={{ ...wonDeal, stage: "negotiation", probability: 60, close_date: null }}
      />,
    );
    const stage = await screen.findByLabelText("Stage");
    const probability = screen.getByLabelText("Probability (%)");
    expect(probability).toHaveValue("60");
    await userEvent.selectOptions(stage, "proposal");
    expect(probability).toHaveValue("50");
    await userEvent.selectOptions(stage, "negotiation");
    expect(probability).toHaveValue("60");
  });

  it("lists every contact of the chosen organization as main contact, and none before one is chosen", async () => {
    const people = Array.from({ length: 120 }, (_, i) => ({
      id: i + 1,
      name: `Person ${i + 1}`,
      organization: { id: 1, name: "Acme" },
    }));
    mockApi(({ url }) => {
      if (url.pathname !== "/api/contacts") return undefined;
      if (url.searchParams.get("organization_id") !== "1")
        return { body: { items: [], total: 0, page: 1, page_size: 100 } };
      const page = Number(url.searchParams.get("page") ?? 1);
      const size = Number(url.searchParams.get("page_size"));
      return {
        body: { items: people.slice((page - 1) * size, page * size), total: people.length, page, page_size: size },
      };
    });
    renderWithProviders(<DealForm open onOpenChange={() => {}} />);
    const mainContact = await screen.findByLabelText("Main contact");
    expect(Array.from((mainContact as HTMLSelectElement).options).map((o) => o.text)).toEqual(["No main contact"]);
    await userEvent.selectOptions(screen.getByLabelText("Organization"), "Acme");
    expect(await screen.findByRole("option", { name: "Person 120" })).toBeInTheDocument();
    expect((mainContact as HTMLSelectElement).options).toHaveLength(121);
  });

  it("offers “Also show on the contact's timeline”, ticked, only on a deal with a main contact", async () => {
    mockApi();
    const { unmount } = renderWithProviders(
      <ActivityForm
        open
        onOpenChange={() => {}}
        deal={{ id: 4, name: "Rollout", main_contact: { id: 5, name: "Ana Lopez" } }}
      />,
    );
    const box = await screen.findByLabelText(/Also show on the contact's timeline/);
    expect(box).toBeChecked();
    unmount();

    renderWithProviders(
      <ActivityForm open onOpenChange={() => {}} deal={{ id: 4, name: "Rollout", main_contact: null }} />,
    );
    await screen.findByLabelText("Description");
    expect(screen.queryByLabelText(/Also show on the contact's timeline/)).not.toBeInTheDocument();
  });

  it("logs an activity on a deal without the contact when the box is unticked", async () => {
    const { calls } = mockApi(({ method, url }) =>
      method === "POST" && url.pathname === "/api/activities" ? { status: 201, body: { id: 1 } } : undefined,
    );
    renderWithProviders(
      <ActivityForm
        open
        onOpenChange={() => {}}
        deal={{ id: 4, name: "Rollout", main_contact: { id: 5, name: "Ana Lopez" } }}
      />,
    );
    await userEvent.click(await screen.findByRole("radio", { name: "Call" }));
    await userEvent.type(screen.getByLabelText("Description"), "Called about pricing");
    fireEvent.change(screen.getByLabelText("Follow-up date"), { target: { value: "2026-12-09" } });
    await userEvent.click(screen.getByLabelText(/Also show on the contact's timeline/));
    await userEvent.click(screen.getByRole("button", { name: "Log activity" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!.body as Record<string, unknown>;
    expect(post).toMatchObject({
      kind: "call",
      description: "Called about pricing",
      deal_id: 4,
      contact_id: null,
      follow_up_date: "2026-12-09",
      also_on_contact: false,
    });
  });
});
