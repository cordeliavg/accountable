/** R64, R65: what's wrong with the model, and warnings before it runs out, above the message box. */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { CopilotStatus } from "../api/types";
import { READY, answer, copilotApi, renderCopilot, streamOf } from "../test/copilot";
import { CopilotNotice } from "./CopilotNotice";

const NOT_SET_UP =
  "The Copilot isn't set up. It needs an OpenRouter key, OPENROUTER_API_KEY, in .env, or in the service's Environment on Render.";

const PROBLEMS: [string, string][] = [
  ["not_set_up", NOT_SET_UP],
  ["key_refused", "OpenRouter didn't accept the key in OPENROUTER_API_KEY. Check it on openrouter.ai."],
  ["credits_run_out", "The OpenRouter credits have run out. Add credits on openrouter.ai."],
  ["key_limit", "This key's credit limit is used up. Raise it on openrouter.ai, or wait for it to reset."],
  ["rate_limited", "OpenRouter's request limit has been reached. Try again after 6:00 PM."],
  ["no_tools", "The model in OPENROUTER_MODEL can't use tools, so it can't run the Copilot. Choose another model."],
  ["unreachable", "Couldn't reach OpenRouter. Try again in a moment."],
  ["other", "OpenRouter couldn't answer: No provider available"],
];

async function openPanel() {
  await userEvent.click(screen.getByRole("button", { name: "Copilot" }));
}

describe("the Copilot's notices (R64, R65)", () => {
  it.each(PROBLEMS)("says %s in an error box, as text", (code, message) => {
    render(<CopilotNotice status={{ ...READY, error: { code, message } }} />);
    const box = screen.getByRole("alert");
    expect(box).toHaveTextContent(message);
    expect(box).toHaveClass("formerror");
    expect(box.querySelector("a")).toBeNull();
  });

  it("can't be used without a key", async () => {
    const noKey: CopilotStatus = { ...READY, key_set: false, error: { code: "not_set_up", message: NOT_SET_UP } };
    copilotApi({ status: noKey });
    renderCopilot();
    await openPanel();
    expect(await screen.findByRole("alert")).toHaveTextContent(NOT_SET_UP);
    expect(screen.getByRole("textbox", { name: "Message the Copilot" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Which deals close this month?" })).toBeDisabled();
  });

  it("shows each warning in a note box", () => {
    const warnings = [
      "8 free requests left today. Each answer can use several.",
      "$0.42 of $5.00 credit left on this key.",
    ];
    render(<CopilotNotice status={{ ...READY, warnings }} />);
    for (const warning of warnings) expect(screen.getByText(warning)).toHaveClass("copilot-warning");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a question's problem once, even when the key's status says the same", () => {
    const limit = {
      code: "rate_limited",
      message: "OpenRouter's request limit has been reached. Try again in a minute.",
    };
    render(<CopilotNotice status={{ ...READY, error: limit }} latest={limit} />);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("asks for the status when the panel opens and again after each answer", async () => {
    let status = READY;
    const api = copilotApi({
      status: () => status,
      onAsk: () => {
        status = { ...READY, warnings: ["9 free requests left today. Each answer can use several."] };
        return streamOf(answer("Done looking."));
      },
    });
    renderCopilot();
    await openPanel();
    await waitFor(() => expect(api.statusChecks()).toBe(1));
    await userEvent.type(screen.getByRole("textbox", { name: "Message the Copilot" }), "Hi{Enter}");
    await screen.findByText("Done looking.");
    expect(await screen.findByText("9 free requests left today. Each answer can use several.")).toBeVisible();
    expect(api.statusChecks()).toBe(2);
  });

  it("puts a question's problem above the message box", async () => {
    copilotApi({
      onAsk: () =>
        streamOf({
          type: "error",
          code: "too_many_steps",
          message: "That took too many steps. Try a narrower question.",
        }),
    });
    renderCopilot();
    await openPanel();
    await userEvent.type(screen.getByRole("textbox", { name: "Message the Copilot" }), "Everything{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("That took too many steps. Try a narrower question.");
    expect(screen.getByText("No answer.")).toBeVisible();
  });

  it("lets the panel work when the status can't be checked", async () => {
    const { fetchMock } = copilotApi();
    const answerOf = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) =>
      String(input).endsWith("/api/copilot/status")
        ? new Response("Bad gateway", { status: 502 })
        : answerOf(input, init),
    );
    renderCopilot();
    await openPanel();
    expect(screen.getByRole("textbox", { name: "Message the Copilot" })).toBeEnabled();
    expect(screen.getByText("Model: …")).toBeVisible();
  });
});
