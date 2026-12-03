import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { deal, pipelineOf } from "./fixtures";
import type { Pipeline } from "../../api/types";

/**
 * jsdom lays nothing out, so every box would be 0×0 and dnd-kit could find no target.
 * This gives the board a simple layout: columns side by side, cards stacked in each.
 */
const COLUMN_WIDTH = 300;
const CARD_HEIGHT = 120;
function layout(this: HTMLElement): DOMRect {
  const box = (left: number, top: number, width: number, height: number) =>
    ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect;
  const column = this.closest<HTMLElement>("[data-stage]");
  if (!column) {
    // The lifted copy of a dragged card starts where the card was picked up.
    const lifted = this.classList.contains("lifted") || this.querySelector(".lifted");
    const picked = document.querySelector<HTMLElement>(".card.placeholder");
    if (lifted && picked) return (overlayBox ??= layout.call(picked));
    return box(0, 0, 0, 0);
  }
  const columns = Array.from(document.querySelectorAll("[data-stage]"));
  const left = columns.indexOf(column) * COLUMN_WIDTH;
  if (this === column) return box(left, 0, COLUMN_WIDTH - 20, 2000);
  if (this.dataset.dealId) {
    const cards = Array.from(column.querySelectorAll("[data-deal-id]"));
    return box(left + 10, 100 + cards.indexOf(this) * CARD_HEIGHT, COLUMN_WIDTH - 40, CARD_HEIGHT - 20);
  }
  return box(0, 0, 0, 0);
}

let overlayBox: DOMRect | undefined;
let original: typeof HTMLElement.prototype.getBoundingClientRect;
beforeEach(() => {
  overlayBox = undefined;
  original = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = layout;
});
afterEach(() => {
  HTMLElement.prototype.getBoundingClientRect = original;
});

const board = pipelineOf([
  deal(1, "new", 100_000, { name: "Fleet tracking pilot" }),
  deal(2, "new", 50_000, { name: "Booking site" }),
  deal(3, "qualified", 200_000, { name: "Warehouse racking upgrade" }),
]);

function renderBoard(pipeline: Pipeline = board, query = "") {
  const onMove = vi.fn();
  const onOpen = vi.fn();
  render(
    <MemoryRouter>
      <Board pipeline={pipeline} query={query} onMove={onMove} onOpen={onOpen} onAdd={vi.fn()} />
    </MemoryRouter>,
  );
  return { onMove, onOpen };
}

const card = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
const column = (name: string) => screen.getByRole("region", { name });
// The keyboard sensor starts listening for the arrow keys a moment after it picks a card up.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

async function press(key: string) {
  await userEvent.keyboard(key);
  await settle();
}

describe("Board by keyboard (R29, R31)", () => {
  it("Enter opens the deal and does not pick it up", async () => {
    const { onOpen, onMove } = renderBoard();
    card("Booking site").focus();
    await press("{Enter}");
    expect(onOpen).toHaveBeenCalledWith(2);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("Space picks a card up, the right arrow moves it to the next column, and Space drops it", async () => {
    const { onMove } = renderBoard();
    card("Booking site").focus();
    await press("[Space]");
    await press("[ArrowRight]");
    await waitFor(() => expect(within(column("Qualified")).queryByText("Booking site")).toBeInTheDocument());
    await press("[Space]");
    await waitFor(() => expect(onMove).toHaveBeenCalledTimes(1));
    const move = onMove.mock.calls[0][0];
    expect(move.dealId).toBe(2);
    expect(move.stage).toBe("qualified");
    expect([move.before_id, move.after_id]).toContain(3);
  });

  it("the down arrow moves a card below the next one in its column", async () => {
    const { onMove } = renderBoard();
    card("Fleet tracking pilot").focus();
    await press("[Space]");
    await press("[ArrowDown]");
    await press("[Space]");
    await waitFor(() => expect(onMove).toHaveBeenCalledTimes(1));
    expect(onMove.mock.calls[0][0]).toMatchObject({ dealId: 1, stage: "new", index: 1, before_id: 2, after_id: null });
  });

  it("Escape puts the card back where it was and saves nothing", async () => {
    const { onMove } = renderBoard();
    card("Booking site").focus();
    await press("[Space]");
    await press("[ArrowRight]");
    await press("{Escape}");
    await waitFor(() => expect(within(column("New")).getByText("Booking site")).toBeInTheDocument());
    expect(within(column("Qualified")).queryByText("Booking site")).not.toBeInTheDocument();
    expect(onMove).not.toHaveBeenCalled();
  });

  it("dropping a card where it started saves nothing", async () => {
    const { onMove } = renderBoard();
    card("Booking site").focus();
    await press("[Space]");
    await press("[Space]");
    await settle();
    expect(onMove).not.toHaveBeenCalled();
  });

  it("places a card among every card of the column, including those the search hides", async () => {
    const { onMove } = renderBoard(
      pipelineOf([
        deal(1, "new", 100_000, { name: "Fleet tracking pilot" }),
        deal(3, "qualified", 200_000, { name: "Hidden by search" }),
        deal(4, "qualified", 200_000, { name: "Fleet racking" }),
      ]),
      "fleet",
    );
    card("Fleet tracking pilot").focus();
    await press("[Space]");
    await press("[ArrowRight]");
    await press("[ArrowDown]");
    await press("[Space]");
    await waitFor(() => expect(onMove).toHaveBeenCalledTimes(1));
    const move = onMove.mock.calls[0][0];
    // Below "Fleet racking", the only card shown, is after the hidden card too: place 2 of 0-2.
    expect(move).toEqual({ dealId: 1, stage: "qualified", index: 2, before_id: 4, after_id: null });
  });
});
