import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Board, CARDS_PER_STEP } from "./Board";
import { deal, pipelineOf } from "./fixtures";
import { matchesSearch } from "./boardMoves";

const board = pipelineOf([
  deal(1, "new", 100_000, { name: "Fleet tracking pilot", organization: { id: 1, name: "Bluefin Freight" } }),
  deal(2, "new", 50_000, { name: "Booking site", organization: { id: 2, name: "Casa Solana México" } }),
  deal(3, "proposal", 5_800_000, {
    name: "Warehouse racking upgrade",
    late: true,
    close_date: "2026-11-20",
    main_contact: { id: 9, name: "Tom Becker" },
  }),
  deal(4, "won", 20_000, { name: "Route planning licence", close_date: "2026-12-01" }),
]);

function renderBoard(query = "", pipeline = board) {
  return render(
    <MemoryRouter>
      <Board pipeline={pipeline} query={query} onMove={vi.fn()} onOpen={vi.fn()} onAdd={vi.fn()} />
    </MemoryRouter>,
  );
}

const column = (name: string) => screen.getByRole("region", { name });

describe("Board (R10, R28, R43)", () => {
  it("shows six columns with their counts and figures", () => {
    renderBoard();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "New",
      "Qualified",
      "Proposal",
      "Negotiation",
      "Won",
      "Lost",
    ]);
    expect(within(column("New")).getByLabelText("2 deals")).toBeInTheDocument();
    expect(within(column("New")).getByTestId("value-new")).toHaveTextContent("$1.5K");
    expect(within(column("Won")).getByText("Closed in the last 90 days")).toBeInTheDocument();
    expect(within(column("Won")).getByRole("link", { name: "View all in Deals" })).toHaveAttribute(
      "href",
      "/deals?stage=won",
    );
    expect(within(column("New")).getByRole("button", { name: "+ Add deal" })).toBeInTheDocument();
  });

  it("hides cards that don't match the search, but keeps every total", () => {
    renderBoard("mexico");
    expect(screen.getByText("Booking site")).toBeInTheDocument();
    expect(screen.queryByText("Fleet tracking pilot")).not.toBeInTheDocument();
    expect(screen.queryByText("Warehouse racking upgrade")).not.toBeInTheDocument();
    expect(within(column("New")).getByLabelText("2 deals")).toBeInTheDocument();
    expect(within(column("Proposal")).getByTestId("value-proposal")).toHaveTextContent("$58K");
  });

  it("matches the deal, organization or main contact, ignoring accents", () => {
    expect(matchesSearch(board.columns[0].deals[1], "MEXICO")).toBe(true);
    expect(matchesSearch(board.columns[2].deals[0], "tom")).toBe(true);
    expect(matchesSearch(board.columns[2].deals[0], "tom zzz")).toBe(false);
  });

  it("marks late cards with the Late badge and the date they were due", () => {
    renderBoard();
    const late = screen.getByText("Warehouse racking upgrade").closest(".card")!;
    expect(late).toHaveClass("islate");
    expect(within(late as HTMLElement).getByText("Late")).toBeInTheDocument();
    expect(within(late as HTMLElement).getByText("Was due Nov 20")).toBeInTheDocument();
    expect(within(late as HTMLElement).queryByText("Tom Becker")).not.toBeInTheDocument();
    const won = screen.getByText("Route planning licence").closest(".card")!;
    expect(won.querySelector(".meter")).toBeNull();
  });

  it("draws the first 50 cards of a big column, with Show more", () => {
    const many = pipelineOf(Array.from({ length: 120 }, (_, i) => deal(i + 1, "new", 1_000)));
    renderBoard("", many);
    expect(within(column("New")).getAllByRole("button", { name: /^Deal \d+/ })).toHaveLength(CARDS_PER_STEP);
    expect(within(column("New")).getByLabelText("120 deals")).toBeInTheDocument();
    fireEvent.click(within(column("New")).getByRole("button", { name: /Show 50 more/ }));
    expect(within(column("New")).getAllByRole("button", { name: /^Deal \d+/ })).toHaveLength(2 * CARDS_PER_STEP);
    expect(within(column("New")).getByRole("button", { name: /Show 20 more/ })).toBeInTheDocument();
  });
});
