import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { FollowUpBadge, Timeline } from "./Timeline";
import { mockApi, renderWithProviders } from "../test/utils";
import type { TimelineEntry } from "../api/types";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

beforeEach(() => {
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

const entry = (id: number, extra: Partial<TimelineEntry> = {}): TimelineEntry => ({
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

const ENTRIES: TimelineEntry[] = [
  entry(1, { kind: "call", description: "Pricing call", deal: { id: 3, name: "Racking", stage: "proposal" } }),
  entry(2, {
    kind: "stage_change",
    description: null,
    details: { from: null, to: "new" },
    deal: { id: 3, name: "Racking", stage: "new" },
  }),
  entry(3, { kind: "status_change", description: null, details: { from: "lead", to: "qualified" } }),
  entry(4, { kind: "email", description: null }),
];

describe("Timeline (R17-R19)", () => {
  it("shows notes, calls and emails with Edit and Delete, and system entries without them", () => {
    mockApi();
    renderWithProviders(<Timeline entries={ENTRIES} showDeal />);
    const items = within(screen.getByRole("list", { name: "Timeline" })).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(within(items[0]).getByText("Pricing call")).toBeInTheDocument();
    expect(within(items[0]).getByRole("link", { name: "Racking" })).toHaveAttribute("href", "/deals/3");
    expect(within(items[0]).getByRole("button", { name: "Edit call" })).toBeInTheDocument();
    expect(within(items[1]).getByText("Created in New")).toBeInTheDocument();
    expect(items[1]).toHaveClass("sys");
    expect(within(items[1]).queryByRole("button")).not.toBeInTheDocument();
    expect(within(items[1]).queryByRole("link")).not.toBeInTheDocument();
    expect(within(items[2]).getByText("Status changed from Lead to Qualified")).toBeInTheDocument();
    expect(within(items[3]).getByRole("button", { name: "Delete email" })).toBeInTheDocument();
  });

  it("names who added each entry after its time, or Sample data (R49)", () => {
    mockApi();
    renderWithProviders(
      <Timeline
        entries={[entry(1, { created_by: { id: "ana-id", name: "Ana Ruiz" } }), entry(2, { created_by: null })]}
      />,
    );
    const items = within(screen.getByRole("list", { name: "Timeline" })).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent(/Nov 1, 2026, \d+:\d+ [AP]M · Ana Ruiz/);
    expect(items[1]).toHaveTextContent(/· Sample data/);
  });

  it("leaves out the deal's name unless asked", () => {
    mockApi();
    renderWithProviders(<Timeline entries={ENTRIES} />);
    expect(screen.queryByRole("link", { name: "Racking" })).not.toBeInTheDocument();
  });

  it("shows its empty line", () => {
    mockApi();
    renderWithProviders(<Timeline entries={[]} empty="Nothing here." />);
    expect(screen.getByText("Nothing here.")).toBeInTheDocument();
  });

  it("opens the activity form to edit an entry", async () => {
    mockApi();
    renderWithProviders(<Timeline entries={ENTRIES} />);
    await userEvent.click(screen.getByRole("button", { name: "Edit call" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByDisplayValue("Pricing call")).toBeInTheDocument();
  });

  it("deletes an entry after asking, quoting it", async () => {
    const { calls } = mockApi(({ method, url }) =>
      method === "DELETE" && url.pathname === "/api/activities/1" ? { status: 204 } : undefined,
    );
    renderWithProviders(<Timeline entries={ENTRIES} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete call" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete this call?" });
    expect(within(dialog).getByText("“Pricing call”. This can't be undone.")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Deleted the call"));
    expect(calls.some((c) => c.method === "DELETE" && c.path === "/api/activities/1")).toBe(true);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the dialog open and says why when a delete fails, and Cancel closes it", async () => {
    mockApi(({ method }) =>
      method === "DELETE"
        ? { status: 500, body: { error: { code: "server_error", message: "Nothing was deleted", fields: {} } } }
        : undefined,
    );
    renderWithProviders(<Timeline entries={ENTRIES} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete email" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete this email?" });
    expect(within(dialog).getByText("This can't be undone.")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Nothing was deleted"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("FollowUpBadge (R22)", () => {
  const today = "2026-12-02";
  it("says done, overdue or due, and nothing without a date", () => {
    const { rerender, container } = render(<FollowUpBadge entry={entry(1)} today={today} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<FollowUpBadge entry={entry(1, { follow_up_date: "2026-11-30", follow_up_done: true })} today={today} />);
    expect(screen.getByText("Follow-up done")).toBeInTheDocument();
    rerender(<FollowUpBadge entry={entry(1, { follow_up_date: "2026-11-30" })} today={today} />);
    expect(screen.getByText("Overdue Nov 30")).toBeInTheDocument();
    rerender(<FollowUpBadge entry={entry(1, { follow_up_date: "2026-12-10" })} today={today} />);
    expect(screen.getByText("Due Dec 10")).toBeInTheDocument();
  });
});
