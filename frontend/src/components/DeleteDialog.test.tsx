import { screen, waitFor, within } from "@testing-library/react";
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
    deals: [{ id: 21, name: "Acme rollout" }],
    activities: [],
  },
  effects: { all: effects(6, 3, [{ id: 30, name: "Bluefin pilot" }]), only: effects(0) },
};

function Harness({ kind = "organizations" as const, id = 1, name = "Acme", onDeleted = vi.fn() }) {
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
