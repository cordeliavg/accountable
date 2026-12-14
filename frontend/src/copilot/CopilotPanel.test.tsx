/** R57, R58: opening and closing the panel, asking, Stop, a new conversation, and steps as they stream. */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { answer, copilotApi, liveStream, renderCopilot, streamOf } from "../test/copilot";

afterEach(() => localStorage.clear());

const copilotButton = () => screen.getByRole("button", { name: "Copilot" });
const panel = () => screen.getByRole("region", { name: "Copilot" });
const messageBox = () => screen.getByRole("textbox", { name: "Message the Copilot" });

async function openPanel() {
  await userEvent.click(copilotButton());
  return panel();
}

describe("the Copilot panel (R57)", () => {
  it("opens from the top bar with the cursor in the message box", async () => {
    copilotApi();
    renderCopilot();
    expect(copilotButton()).toHaveAttribute("aria-pressed", "false");
    await openPanel();
    expect(copilotButton()).toHaveAttribute("aria-pressed", "true");
    expect(copilotButton()).toHaveAttribute("aria-controls", "copilot-panel");
    expect(messageBox()).toHaveFocus();
    expect(messageBox()).toHaveAttribute("placeholder", "Ask about your CRM or your books");
    expect(await screen.findByText("Model: openrouter/free")).toBeInTheDocument();
  });

  it.each([
    ["Escape inside it", async () => userEvent.keyboard("{Escape}")],
    ["its close button", async () => userEvent.click(within(panel()).getByRole("button", { name: "Close" }))],
    ["the Copilot button", async () => userEvent.click(copilotButton())],
  ])("closes with %s, and focus goes back to the Copilot button", async (_how, close) => {
    copilotApi();
    renderCopilot();
    await openPanel();
    await close();
    expect(screen.queryByRole("region", { name: "Copilot" })).not.toBeInTheDocument();
    expect(copilotButton()).toHaveFocus();
    expect(copilotButton()).toHaveAttribute("aria-pressed", "false");
  });

  it("isn't a dialog: Escape outside it leaves it open", async () => {
    copilotApi();
    renderCopilot();
    await openPanel();
    screen.getByRole("link", { name: "Deals" }).focus();
    expect(screen.getByRole("link", { name: "Deals" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(panel()).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the empty state, and its examples send themselves", async () => {
    const { asked } = copilotApi({ onAsk: () => streamOf(answer("6 open deals close this month.")) });
    renderCopilot();
    await openPanel();
    expect(screen.getByText("Ask about your CRM and your books, or ask for a change to the CRM.")).toBeVisible();
    const examples = [
      "Which deals close this month?",
      "Which follow-ups are overdue?",
      "Which open deals haven't moved in 30 days?",
      "Who owes us money?",
    ];
    for (const example of examples) expect(screen.getByRole("button", { name: example })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Which deals close this month?" }));
    expect(await screen.findByText("6 open deals close this month.")).toBeVisible();
    expect(asked[0].messages).toEqual([{ role: "user", content: "Which deals close this month?" }]);
    expect(screen.queryByText(/Ask about your CRM and your books/)).not.toBeInTheDocument();
  });

  // Both presses land inside one act(), before React redraws, so only the conversation's own ref can
  // stop the second (AGENTS.md). A double click a tick apart wouldn't show it.
  it("asks once however quickly an example is pressed", async () => {
    const { asked } = copilotApi({ onAsk: () => liveStream() });
    renderCopilot();
    await openPanel();
    const example = screen.getByRole("button", { name: "Who owes us money?" });
    act(() => {
      example.click();
      example.click();
    });
    await waitFor(() => expect(asked).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(asked).toHaveLength(1);
    expect(within(panel()).getAllByText("Who owes us money?")).toHaveLength(1);
  });

  it("asks once however quickly Send is pressed", async () => {
    const { asked } = copilotApi({ onAsk: () => liveStream() });
    renderCopilot();
    await openPanel();
    await userEvent.type(messageBox(), "Which invoices are overdue?");
    const send = within(panel()).getByRole("button", { name: "Send" });
    act(() => {
      send.click();
      send.click();
    });
    await waitFor(() => expect(asked).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(asked).toHaveLength(1);
    expect(within(panel()).getAllByText("Which invoices are overdue?")).toHaveLength(1);
  });

  it("sends with Enter, and Shift+Enter starts a new line", async () => {
    const { asked } = copilotApi();
    renderCopilot();
    await openPanel();
    await userEvent.type(messageBox(), "First line{Shift>}{Enter}{/Shift}second line");
    expect(messageBox()).toHaveValue("First line\nsecond line");
    expect(asked).toHaveLength(0);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0].messages[0].content).toBe("First line\nsecond line");
    expect(messageBox()).toHaveValue("");
    expect(
      await screen.findByText("First line second line", { normalizer: (t) => t.replace(/\s+/g, " ") }),
    ).toBeVisible();
  });

  it("takes at most 2,000 characters, and sends nothing blank", async () => {
    const { asked } = copilotApi();
    renderCopilot();
    await openPanel();
    expect(messageBox()).toHaveAttribute("maxLength", "2000");
    await userEvent.type(messageBox(), "   {Enter}");
    expect(asked).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("shows each step as it streams in, then the answer", async () => {
    const stream = liveStream();
    copilotApi({ onAsk: () => stream });
    renderCopilot();
    await openPanel();
    await userEvent.type(messageBox(), "Which deals close this month?{Enter}");
    stream.send({ type: "step", id: 1, label: "Looking up open deals closing Dec 1 – Dec 31, 2026", state: "running" });
    const running = await screen.findByText("Looking up open deals closing Dec 1 – Dec 31, 2026");
    expect(within(running.closest("li")!).getByRole("img", { name: "Running" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stop" })).toBeVisible();
    stream.send({
      type: "step",
      id: 1,
      label: "Looked up open deals closing Dec 1 – Dec 31, 2026: 6 found",
      state: "done",
    });
    const done = await screen.findByText(/Looked up open deals closing Dec 1 – Dec 31, 2026:/);
    expect(within(done.closest("li")!).getByRole("img", { name: "Done" })).toBeInTheDocument();
    expect(within(done.closest("li")!).getByText("6")).toHaveClass("mono");
    expect(screen.queryByText(/^Looking up/)).not.toBeInTheDocument();
    stream.send(answer("Six deals."));
    stream.end();
    expect(await screen.findByText("Six deals.")).toBeVisible();
    expect(await screen.findByRole("button", { name: "Send" })).toBeVisible();
  });

  it("keeps what arrived when stopped, marked Stopped", async () => {
    const stream = liveStream();
    const { asked } = copilotApi({ onAsk: () => stream });
    renderCopilot();
    await openPanel();
    await userEvent.type(messageBox(), "Which follow-ups are overdue?{Enter}");
    stream.send({ type: "step", id: 1, label: "Looking up overdue follow-ups", state: "running" });
    await screen.findByText("Looking up overdue follow-ups");
    await userEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(await screen.findByText("Stopped")).toBeVisible();
    const step = screen.getByText("Looking up overdue follow-ups").closest("li")!;
    expect(within(step).getByRole("img", { name: "Failed" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(asked).toHaveLength(1);
  });

  it("starts a new conversation with nothing of the old one", async () => {
    const { asked } = copilotApi();
    renderCopilot();
    await openPanel();
    await userEvent.type(messageBox(), "First question{Enter}");
    await screen.findByText("Hello");
    await userEvent.click(within(panel()).getByRole("button", { name: "New conversation" }));
    expect(screen.queryByText("First question")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Which deals close this month?" })).toBeVisible();
    expect(messageBox()).toHaveFocus();
    await userEvent.type(messageBox(), "Second question{Enter}");
    await waitFor(() => expect(asked).toHaveLength(2));
    expect(asked[1].messages).toEqual([{ role: "user", content: "Second question" }]);
  });

  it("sends the conversation so far, with what each answer brought back", async () => {
    const { asked } = copilotApi({
      onAsk: () =>
        streamOf(
          answer("One", {
            history: [
              { role: "tool", content: "data", tool_call_id: "c1" },
              { role: "assistant", content: "One" },
            ],
          }),
        ),
    });
    renderCopilot();
    await openPanel();
    await userEvent.type(messageBox(), "First{Enter}");
    await screen.findByText("One");
    await userEvent.type(messageBox(), "Second{Enter}");
    await waitFor(() => expect(asked).toHaveLength(2));
    expect(asked[1].messages.map((m) => m.role)).toEqual(["user", "tool", "assistant", "user"]);
  });

  it("keeps the conversation while the person moves between pages", async () => {
    copilotApi({ onAsk: () => streamOf(answer("Kept answer")) });
    renderCopilot();
    await openPanel();
    await userEvent.type(messageBox(), "Keep this{Enter}");
    await screen.findByText("Kept answer");
    await userEvent.click(screen.getByRole("link", { name: "Deals" }));
    expect(screen.getByRole("heading", { name: "Deals page" })).toBeVisible();
    expect(screen.getByText("Kept answer")).toBeVisible();
    await userEvent.click(copilotButton());
    await userEvent.click(copilotButton());
    expect(screen.getByText("Keep this")).toBeVisible();
  });

  it("says when the server can't be reached", async () => {
    copilotApi({
      onAsk: () => {
        throw new TypeError("Failed to fetch");
      },
    });
    renderCopilot();
    await openPanel();
    fireEvent.change(messageBox(), { target: { value: "Hello" } });
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Can't reach the Accountable server/);
    expect(screen.getByText("No answer.")).toBeVisible();
  });
});
