import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DeleteDialog, deletedMessage } from "./DeleteDialog";
import { mockApi, renderWithProviders } from "../test/utils";

afterEach(() => vi.unstubAllGlobals());

const effects = (linked: number, without = 0, losing: { id: number; name: string }[] = []) => ({
  contacts: 0,
  deals: 0,
  activities: 0,
  activities_without_link: without,
  linked_records: linked,
  deals_losing_contact: losing,
  refused: null as string | null,
});

const ACME_LINKS = {
  kind: "organization",
  id: 1,
  name: "Acme",
  has_links: true,
  groups: {
    contacts: [
      { id: 11, name: "Ana Lopez" },
      { id: 12, name: "Ben Ortiz" },
    ],
    deals: [{ id: 21, name: "Acme rollout", held_by: [] as { noun: string; count: number }[] }],
    activities: [],
  },
  held_by: [] as { noun: string; count: number }[],
  effects: { all: effects(6, 3, [{ id: 30, name: "Bluefin pilot" }]), only: effects(0) },
};

function Harness({
  kind = "organizations",
  id = 1,
  name = "Acme",
  onDeleted = vi.fn(),
}: {
  kind?: "organizations" | "contacts" | "deals";
  id?: number;
  name?: string;
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Delete {name}</button>
      <DeleteDialog kind={kind} id={id} name={name} open={open} onOpenChange={setOpen} onDeleted={onDeleted} />
    </>
  );
}

describe("DeleteDialog (R33, R35, Risk 16)", () => {
  it("with no links offers Delete and Cancel", async () => {
    const { calls } = mockApi(
      ({ url }) =>
        url.pathname === "/api/organizations/1/links"
          ? { body: { ...ACME_LINKS, has_links: false, groups: { contacts: [], deals: [], activities: [] } } }
          : undefined,
      ({ method, url }) =>
        method === "POST" && url.pathname === "/api/organizations/1/delete"
          ? { body: { kind: "organization", id: 1, name: "Acme", ...effects(0) } }
          : undefined,
    );
    const onDeleted = vi.fn();
    renderWithProviders(<Harness onDeleted={onDeleted} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Acme?" });
    await within(dialog).findByText(/It can't be undone/);
    expect(within(dialog).queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ mode: "all" });
  });

  it("deletes once however quickly Delete is pressed", async () => {
    const { calls } = mockApi(
      ({ url }) =>
        url.pathname === "/api/organizations/1/links"
          ? { body: { ...ACME_LINKS, has_links: false, groups: { contacts: [], deals: [], activities: [] } } }
          : undefined,
      ({ method, url }) =>
        method === "POST" && url.pathname === "/api/organizations/1/delete"
          ? { body: { kind: "organization", id: 1, name: "Acme", ...effects(0) } }
          : undefined,
    );
    const onDeleted = vi.fn();
    renderWithProviders(<Harness onDeleted={onDeleted} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Acme?" });
    await within(dialog).findByText(/It can't be undone/);
    const remove = within(dialog).getByRole("button", { name: "Delete" });
    // Both presses land before React redraws the button as disabled.
    act(() => {
      remove.click();
      remove.click();
    });
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });

  it("with links lists them by kind, with three choices and an unticked checklist", async () => {
    mockApi(
      ({ url }) => (url.pathname === "/api/organizations/1/links" ? { body: ACME_LINKS } : undefined),
      ({ method, body }) =>
        method === "POST" && (body as { dry_run?: boolean }).dry_run ? { body: effects(1) } : undefined,
    );
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Acme?" });
    expect(await within(dialog).findByRole("heading", { name: "Contacts (2)" })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Deals (1)" })).toBeInTheDocument();
    expect(within(dialog).getByText("Ben Ortiz")).toBeInTheDocument();
    const radios = within(dialog).getAllByRole("radio");
    expect(radios.map((r) => r.textContent)).toEqual([
      expect.stringContaining("Delete everything"),
      expect.stringContaining("Delete only this record"),
      expect.stringContaining("Choose which to delete"),
    ]);
    expect(within(dialog).getByRole("button", { name: "Choose an option" })).toBeDisabled();

    await userEvent.click(within(dialog).getByRole("radio", { name: /Choose which to delete/ }));
    const boxes = within(dialog).getAllByRole("checkbox");
    expect(boxes).toHaveLength(3);
    boxes.forEach((b) => expect(b).not.toBeChecked());
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "Ben Ortiz" }));
    expect(await within(dialog).findByRole("button", { name: "Delete 2 records" })).toBeEnabled();
  });

  it("explains the activities that go too and the deals that lose their main contact", async () => {
    mockApi(({ url }) => (url.pathname === "/api/organizations/1/links" ? { body: ACME_LINKS } : undefined));
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Delete everything/ }));
    expect(
      within(dialog).getByText("3 activities will be deleted because they belong only to records being deleted."),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Bluefin pilot will lose its main contact.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Delete 7 records" })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("radio", { name: /Delete only this record/ }));
    expect(within(dialog).getByRole("button", { name: "Delete 1 record" })).toBeInTheDocument();
    expect(within(dialog).queryByText(/will lose its main contact/)).not.toBeInTheDocument();
  });

  it("closes on Escape and gives focus back to the button that opened it", async () => {
    mockApi(({ url }) => (url.pathname === "/api/organizations/1/links" ? { body: ACME_LINKS } : undefined));
    renderWithProviders(<Harness />);
    const opener = screen.getByRole("button", { name: "Delete Acme" });
    await userEvent.click(opener);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it("says what was deleted", () => {
    expect(deletedMessage({ name: "Acme", linked_records: 4 })).toBe("Deleted Acme and 4 linked records");
    expect(deletedMessage({ name: "Acme", linked_records: 1 })).toBe("Deleted Acme and 1 linked record");
    expect(deletedMessage({ name: "Acme", linked_records: 0 })).toBe("Deleted Acme");
  });
});

describe("a deal that quotes hold (R97)", () => {
  const HELD_WORDS = "Acme rollout has 1 quote, so it can't be deleted.";

  it("can't be deleted: the dialog says why and offers only Close", async () => {
    const words = "This deal has 2 quotes, so it can't be deleted.";
    const { calls } = mockApi(({ url }) =>
      url.pathname === "/api/deals/5/links"
        ? {
            body: {
              kind: "deal",
              id: 5,
              name: "Annual support",
              has_links: false,
              groups: { contacts: [], deals: [], activities: [] },
              held_by: [{ noun: "quote", count: 2 }],
              effects: { all: { ...effects(0), refused: words }, only: { ...effects(0), refused: words } },
            },
          }
        : undefined,
    );
    renderWithProviders(<Harness kind="deals" id={5} name="Annual support" />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Annual support" }));
    const dialog = await screen.findByRole("dialog", { name: "Annual support can't be deleted" });
    expect(within(dialog).getByText(words)).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(expect.arrayContaining(["Close"]));
    expect(within(dialog).queryByRole("button", { name: /^Delete/ })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(calls.filter((call) => call.method === "POST")).toEqual([]);
  });

  it("on an organization an issued invoice was billed to, offers no choice, only Close (R113)", async () => {
    const words = "Acme has 2 invoices, so it can't be deleted.";
    const { calls } = mockApi(({ url }) =>
      url.pathname === "/api/organizations/1/links"
        ? {
            body: {
              ...ACME_LINKS,
              held_by: [{ noun: "invoice", count: 2 }],
              effects: {
                all: { ...ACME_LINKS.effects.all, refused: words },
                only: { ...ACME_LINKS.effects.only, refused: words },
              },
            },
          }
        : undefined,
    );
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme" }));
    const dialog = await screen.findByRole("dialog", { name: "Acme can't be deleted" });
    expect(within(dialog).getByText(words)).toBeInTheDocument();
    expect(within(dialog).queryByRole("radio")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /^Delete/ })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(calls.filter((call) => call.method === "POST")).toEqual([]);
  });

  // The loading dialog gives way to this one once the links arrive, so it can't take the opener
  // from whatever has focus when it opens.
  it.each([
    ["Escape", () => userEvent.keyboard("{Escape}")],
    ["Close", () => userEvent.click(screen.getByRole("button", { name: "Close" }))],
  ])("gives focus back to the button that opened it, on %s", async (_how, close) => {
    mockApi(({ url }) =>
      url.pathname === "/api/deals/5/links"
        ? {
            body: {
              kind: "deal",
              id: 5,
              name: "Annual support",
              has_links: false,
              groups: { contacts: [], deals: [], activities: [] },
              held_by: [{ noun: "quote", count: 2 }],
              effects: { all: effects(0), only: effects(0) },
            },
          }
        : undefined,
    );
    renderWithProviders(<Harness kind="deals" id={5} name="Annual support" />);
    const opener = screen.getByRole("button", { name: "Delete Annual support" });
    await userEvent.click(opener);
    await screen.findByRole("dialog", { name: "Annual support can't be deleted" });
    await close();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(opener).toHaveFocus();
  });

  it("on an organization, turns off Delete everything with the reason, and its held deals can't be ticked", async () => {
    const links = {
      ...ACME_LINKS,
      groups: {
        ...ACME_LINKS.groups,
        deals: [{ id: 21, name: "Acme rollout", held_by: [{ noun: "quote", count: 1 }] }],
      },
      effects: { all: { ...ACME_LINKS.effects.all, refused: HELD_WORDS }, only: effects(0) },
    };
    const { calls } = mockApi(
      ({ url }) => (url.pathname === "/api/organizations/1/links" ? { body: links } : undefined),
      ({ method, body }) => {
        if (method !== "POST") return undefined;
        if ((body as { dry_run?: boolean }).dry_run) return { body: effects(0) };
        return { body: { kind: "organization", id: 1, name: "Acme", ...effects(0) } };
      },
    );
    const onDeleted = vi.fn();
    renderWithProviders(<Harness onDeleted={onDeleted} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Acme?" });

    const everything = await within(dialog).findByRole("radio", { name: /Delete everything/ });
    expect(everything).toBeDisabled();
    expect(everything).toHaveTextContent(HELD_WORDS);

    await userEvent.click(within(dialog).getByRole("radio", { name: /Choose which to delete/ }));
    expect(within(dialog).getByRole("checkbox", { name: /Acme rollout/ })).toBeDisabled();
    expect(within(dialog).getByText("has 1 quote, so it can't be deleted")).toBeInTheDocument();
    expect(within(dialog).getByRole("checkbox", { name: "Ana Lopez" })).toBeEnabled();

    await userEvent.click(within(dialog).getByRole("radio", { name: /Delete only this record/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete 1 record" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(calls.find((call) => call.method === "POST" && !(call.body as { dry_run?: boolean }).dry_run)?.body).toEqual(
      { mode: "only" },
    );
  });

  it("shows the backend's words in the dialog when a teammate's quote stops the delete, and keeps it open", async () => {
    mockApi(
      ({ url }) => (url.pathname === "/api/organizations/1/links" ? { body: ACME_LINKS } : undefined),
      ({ method }) =>
        method === "POST"
          ? { status: 409, body: { error: { code: "http_error", message: HELD_WORDS, fields: {} } } }
          : undefined,
    );
    const onDeleted = vi.fn();
    renderWithProviders(<Harness onDeleted={onDeleted} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Acme" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Acme?" });
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Delete everything/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete 7 records" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(HELD_WORDS);
    expect(screen.getByRole("dialog", { name: "Delete Acme?" })).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
