/** R61: a change card shows the change, waits for Confirm, and settles once with the server's result. */
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { answer, card, copilotApi, liveStream, renderCopilot, streamOf } from "../test/copilot";
import { newQueryClient } from "../test/utils";

type Deferred = { resolve: (reply: { status?: number; body?: unknown }) => void };

async function askForCards(...summaries: string[]) {
  await userEvent.click(screen.getByRole("button", { name: "Copilot" }));
  await userEvent.type(screen.getByRole("textbox", { name: "Message the Copilot" }), "Move it{Enter}");
  for (const summary of summaries) await screen.findByRole("group", { name: summary });
}

const cardFor = (summary = "Move deal: Atlas renewal") => screen.getByRole("group", { name: summary });

function oneCard(...summaries: string[]) {
  const all = summaries.length ? summaries : ["Move deal: Atlas renewal"];
  return () =>
    streamOf(...all.map((s) => ({ type: "card" as const, card: card(s) })), answer("Confirm it on the card."));
}

describe("a change card (R61)", () => {
  it("shows the change, the record, each field and what the rules do too", async () => {
    copilotApi({ onAsk: oneCard() });
    renderCopilot();
    await askForCards("Move deal: Atlas renewal");
    const shown = cardFor();
    expect(within(shown).getByText("Move deal")).toBeVisible();
    expect(within(shown).getByRole("link", { name: "Atlas renewal" })).toHaveAttribute("href", "/deals/12");
    const fields = within(shown)
      .getAllByRole("term")
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(fields).toEqual([
      ["Stage", "Proposal → Won"],
      ["Probability", "50% → 100%"],
    ]);
    expect(within(shown).getByText("100%")).toHaveClass("mono");
    expect(within(shown).getByText("Moving to Won makes Maria Diaz, the main contact, a customer.")).toBeVisible();
    expect(within(shown).getByRole("button", { name: "Confirm" })).toBeEnabled();
  });

  // Both presses land inside one act(), before React redraws the button as disabled, so only the
  // conversation's own ref can stop the second (AGENTS.md). A double click a tick apart wouldn't show it.
  it("confirms with one request however quickly it's pressed, then says Done and refreshes the data on screen", async () => {
    let finish: Deferred["resolve"] = () => {};
    const { confirmed } = copilotApi({
      onAsk: oneCard(),
      onConfirm: () => new Promise((resolve) => (finish = resolve)),
    });
    const queryClient = newQueryClient();
    const refresh = vi.spyOn(queryClient, "invalidateQueries");
    renderCopilot(queryClient);
    await askForCards("Move deal: Atlas renewal");
    const confirm = within(cardFor()).getByRole("button", { name: "Confirm" });
    act(() => {
      confirm.click();
      confirm.click();
    });
    expect(within(cardFor()).getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(within(cardFor()).getByRole("button", { name: "Cancel" })).toBeDisabled();
    refresh.mockClear();
    finish({ body: { id: 12, stage: "won" } });
    expect(await within(cardFor()).findByText("Done")).toBeVisible();
    expect(confirmed).toEqual(["signed-Move deal: Atlas renewal"]);
    expect(within(cardFor()).queryByRole("button")).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalledWith(expect.objectContaining({ predicate: expect.any(Function) }));
  });

  it("cancels without sending anything", async () => {
    const { confirmed } = copilotApi({ onAsk: oneCard() });
    renderCopilot();
    await askForCards("Move deal: Atlas renewal");
    await userEvent.click(within(cardFor()).getByRole("button", { name: "Cancel" }));
    expect(within(cardFor()).getByText("Cancelled")).toBeVisible();
    expect(confirmed).toEqual([]);
  });

  it("says Couldn't save with the API's own message", async () => {
    copilotApi({
      onAsk: oneCard(),
      onConfirm: async () => ({
        status: 422,
        body: { error: { code: "validation_error", message: "Enter a valid email address", fields: {} } },
      }),
    });
    renderCopilot();
    await askForCards("Move deal: Atlas renewal");
    await userEvent.click(within(cardFor()).getByRole("button", { name: "Confirm" }));
    expect(await within(cardFor()).findByRole("alert")).toHaveTextContent("Couldn't save: Enter a valid email address");
  });

  it("says the change has expired on a 409", async () => {
    copilotApi({
      onAsk: oneCard(),
      onConfirm: async () => ({
        status: 409,
        body: { error: { code: "change_expired", message: "This change has expired. Ask again.", fields: {} } },
      }),
    });
    renderCopilot();
    await askForCards("Move deal: Atlas renewal");
    await userEvent.click(within(cardFor()).getByRole("button", { name: "Confirm" }));
    expect(await within(cardFor()).findByRole("alert")).toHaveTextContent(/^This change has expired. Ask again.$/);
  });

  it("keeps each card's own result when two are confirmed one right after the other", async () => {
    const pending: Record<string, Deferred["resolve"]> = {};
    copilotApi({
      onAsk: oneCard("Move deal: Atlas", "Move deal: Borealis"),
      onConfirm: (change) => new Promise((resolve) => (pending[change] = resolve)),
    });
    renderCopilot();
    await askForCards("Move deal: Atlas", "Move deal: Borealis");
    await userEvent.click(within(cardFor("Move deal: Atlas")).getByRole("button", { name: "Confirm" }));
    await userEvent.click(within(cardFor("Move deal: Borealis")).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(Object.keys(pending)).toHaveLength(2));
    // The second answers first.
    pending["signed-Move deal: Borealis"]({ body: { id: 2 } });
    expect(await within(cardFor("Move deal: Borealis")).findByText("Done")).toBeVisible();
    expect(within(cardFor("Move deal: Atlas")).getByRole("button", { name: "Saving…" })).toBeDisabled();
    pending["signed-Move deal: Atlas"]({ body: { id: 1 } });
    expect(await within(cardFor("Move deal: Atlas")).findByText("Done")).toBeVisible();
    expect(within(cardFor("Move deal: Borealis")).getByText("Done")).toBeVisible();
  });

  it("is cancelled by a new message, and the Copilot is told what happened to each card", async () => {
    const streams = [oneCard("Move deal: Atlas", "Add note: Atlas")(), streamOf(answer("Noted."))];
    const { asked, confirmed } = copilotApi({ onAsk: () => streams.shift() ?? liveStream() });
    renderCopilot();
    await askForCards("Move deal: Atlas", "Add note: Atlas");
    await userEvent.click(within(cardFor("Move deal: Atlas")).getByRole("button", { name: "Confirm" }));
    await within(cardFor("Move deal: Atlas")).findByText("Done");
    await userEvent.type(screen.getByRole("textbox", { name: "Message the Copilot" }), "Never mind{Enter}");
    expect(await within(cardFor("Add note: Atlas")).findByText("Cancelled")).toBeVisible();
    await screen.findByText("Noted.");
    expect(confirmed).toEqual(["signed-Move deal: Atlas"]);
    const sent = asked[1].messages;
    expect(sent.filter((m) => m.role === "app").map((m) => m.content)).toEqual([
      'The person confirmed the change "Move deal: Atlas", and it was saved.',
      'The person cancelled the change "Add note: Atlas". Nothing changed.',
    ]);
    expect(sent.at(-1)).toEqual({ role: "user", content: "Never mind" });
  });
});
