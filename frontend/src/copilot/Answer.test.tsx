/** R60, R62, R63: answers as plain text, the records they're based on, and the model that wrote them. */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { CopilotRecord } from "../api/types";
import { Answer } from "./Answer";
import type { AnswerView } from "./useConversation";

function show(answer: Partial<AnswerView>) {
  const view: AnswerView = { text: "", based_on: [], looked_up: true, model: "standin/model:free", ...answer };
  return render(
    <MemoryRouter>
      <Answer answer={view} />
    </MemoryRouter>,
  );
}

const deal = (id: number, name = `Deal ${id}`): CopilotRecord => ({
  kind: "deal",
  id,
  name,
  line: "Atlas Freight · Proposal",
  stage: "proposal",
});

describe("an answer (R60, R62)", () => {
  it("shows HTML, Markdown, a script and a web address as plain text, with no element or link made from them", () => {
    const text =
      '<img src="https://evil.test/x.png" onerror="alert(1)"> **bold** [click](https://evil.test) <script>alert(2)</script> https://evil.test/page';
    const { container } = show({ text });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(container.querySelector("img, script, strong, b")).toBeNull();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("keeps its line breaks", () => {
    show({ text: "Two deals:\n- Atlas\n- Borealis" });
    const paragraph = screen.getByText(/Two deals:/);
    expect(paragraph.textContent).toBe("Two deals:\n- Atlas\n- Borealis");
    expect(paragraph).toHaveClass("copilot-text");
  });

  it("links each record it's based on to its page, with the stage dot for deals", () => {
    show({
      text: "x",
      based_on: [
        deal(12, "Atlas renewal"),
        { kind: "contact", id: 4, name: "Maria Diaz", line: "Atlas Freight", stage: null },
        { kind: "organization", id: 2, name: "Atlas Freight", line: "Logistics", stage: null },
      ],
    });
    const list = screen.getByText("Based on").nextElementSibling as HTMLElement;
    const links = within(list).getAllByRole("link");
    expect(links.map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["Atlas renewal", "/deals/12"],
      ["Maria Diaz", "/contacts/4"],
      ["Atlas Freight", "/organizations/2"],
    ]);
    const items = within(list).getAllByRole("listitem");
    expect(items[0].querySelector(".dot")).not.toBeNull();
    expect(items[1].querySelector(".dot")).toBeNull();
    expect(items[0]).toHaveTextContent("Deal · Atlas Freight · Proposal");
    expect(items[2]).toHaveTextContent("Organization · Logistics");
  });

  it('shows 10 records, then "and 4 more", which expands in place', async () => {
    show({ text: "x", based_on: Array.from({ length: 14 }, (_, i) => deal(i + 1)) });
    expect(screen.getAllByRole("link")).toHaveLength(10);
    await userEvent.click(screen.getByRole("button", { name: "and 4 more" }));
    expect(screen.getAllByRole("link")).toHaveLength(14);
    expect(screen.queryByRole("button", { name: /more/ })).not.toBeInTheDocument();
  });

  it("notes when nothing was looked up, and shows no Based on", () => {
    show({ text: "I can only help with Accountable.", looked_up: false });
    expect(screen.getByText("No records were looked up for this answer.")).toBeVisible();
    expect(screen.queryByText("Based on")).not.toBeInTheDocument();
  });

  it("says which model answered", () => {
    show({ text: "x" });
    expect(screen.getByText("Answered by standin/model:free")).toBeVisible();
    expect(screen.queryByText(/No records were looked up/)).not.toBeInTheDocument();
  });
});
