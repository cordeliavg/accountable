import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import type { Pipeline } from "../../api/types";
import { STAGES } from "../../test/utils";
import { applyMove, neighbours } from "./boardMoves";
import { deal, pipelineOf } from "./fixtures";
import { PIPELINE_KEY, useMoveDeal } from "./useMoveDeal";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const board = pipelineOf([deal(1, "new", 100_000), deal(2, "new", 50_000), deal(3, "proposal", 200_000)]);

function setup(respond: () => Promise<Response>) {
  let finish: (r: Response) => void = () => {};
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).startsWith("/api/stages")) return new Response(JSON.stringify(STAGES));
    if (String(input).includes("/move")) return new Promise<Response>((resolve) => (finish = resolve));
    return respond();
  });
  vi.stubGlobal("fetch", fetchMock);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queryClient.setQueryData(PIPELINE_KEY, board);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useMoveDeal(), { wrapper });
  return { queryClient, hook, answer: (r: Response) => finish(r) };
}

beforeEach(() => vi.mocked(toast.error).mockClear());
afterEach(() => vi.unstubAllGlobals());

describe("moving a deal (R28, R32, Risk 11)", () => {
  it("changes the totals at once, before the save returns", async () => {
    const { queryClient, hook, answer } = setup(async () => new Response(JSON.stringify(board)));
    await waitFor(() => expect(queryClient.getQueryData(["stages"])).toBeDefined());
    act(() => hook.result.current.mutate({ dealId: 1, stage: "proposal", index: 0, before_id: null, after_id: 3 }));
    await waitFor(() => {
      const now = queryClient.getQueryData<Pipeline>(PIPELINE_KEY)!;
      const proposal = now.columns.find((c) => c.stage === "proposal")!;
      expect(proposal.deals.map((d) => d.id)).toEqual([1, 3]);
    });
    const now = queryClient.getQueryData<Pipeline>(PIPELINE_KEY)!;
    const proposal = now.columns.find((c) => c.stage === "proposal")!;
    const fresh = now.columns.find((c) => c.stage === "new")!;
    expect(proposal.count).toBe(2);
    expect(proposal.value_cents).toBe(300_000);
    expect(proposal.expected_cents).toBe(150_000); // both at Proposal's 50%
    expect(fresh.count).toBe(1);
    expect(fresh.value_cents).toBe(50_000);
    expect(now.open.value_cents).toBe(350_000);
    expect(now.open.expected_cents).toBe(155_000);
    expect(hook.result.current.isPending).toBe(true); // the save hasn't returned yet
    answer(new Response(JSON.stringify(deal(1, "proposal", 100_000))));
    await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
  });

  it("puts the board back and says why when the save fails", async () => {
    const { queryClient, hook, answer } = setup(async () => new Response(JSON.stringify(board)));
    await waitFor(() => expect(queryClient.getQueryData(["stages"])).toBeDefined());
    act(() => hook.result.current.mutate({ dealId: 1, stage: "won", index: 0, before_id: null, after_id: null }));
    await waitFor(() => expect(queryClient.getQueryData<Pipeline>(PIPELINE_KEY)!.columns[4].count).toBe(1));
    answer(
      new Response(JSON.stringify({ error: { code: "server_error", message: "The database is busy", fields: {} } }), {
        status: 500,
      }),
    );
    await waitFor(() => expect(hook.result.current.isError).toBe(true));
    expect(queryClient.getQueryData<Pipeline>(PIPELINE_KEY)).toEqual(board);
    expect(toast.error).toHaveBeenCalledWith("Couldn't move the deal: The database is busy");
  });
});

describe("board moves", () => {
  it("moves a card within a column and keeps the totals", () => {
    const moved = applyMove(board, 2, "new", 0, () => 10);
    expect(moved.columns[0].deals.map((d) => d.id)).toEqual([2, 1]);
    expect(moved.columns[0].value_cents).toBe(150_000);
    expect(moved.open).toEqual(board.open);
  });

  it("gives a card moved to Won today's date and 100%", () => {
    const moved = applyMove(board, 3, "won", 0, (s) => (s === "won" ? 100 : 0), "2026-12-02");
    const won = moved.columns.find((c) => c.stage === "won")!;
    expect(won.deals[0]).toMatchObject({
      id: 3,
      stage: "won",
      probability: 100,
      close_date: "2026-12-02",
      late: false,
    });
    expect(moved.open.count).toBe(2);
  });

  it("finds a dropped card's neighbours", () => {
    expect(neighbours([5, 6, 7], 6)).toEqual({ before_id: 5, after_id: 7 });
    expect(neighbours([5, 6, 7], 5)).toEqual({ before_id: null, after_id: 6 });
    expect(neighbours([5], 5)).toEqual({ before_id: null, after_id: null });
  });
});
