/** A fake Copilot backend for the panel's tests: its status, a stream the test controls, and confirmations. */
import { QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import type { CopilotCard, CopilotEvent, CopilotStatus } from "../api/types";
import { TopBar } from "../components/TopBar";
import { CopilotPanel } from "../copilot/CopilotPanel";
import { CopilotProvider, useCopilot } from "../copilot/CopilotProvider";
import { fakeAuth } from "./fakeAuth";
import { mockApi, newQueryClient, Providers } from "./utils";

export const READY: CopilotStatus = {
  model: "openrouter/free",
  key_set: true,
  free_requests: { remaining: 40, limit: 50 },
  credit: null,
  warnings: [],
  error: null,
};

/** A streamed answer the test sends event by event. */
export function liveStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const readable = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  const encoder = new TextEncoder();
  return {
    readable,
    send(event: CopilotEvent) {
      controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
    },
    end() {
      controller.close();
    },
    abort() {
      controller.error(new DOMException("Aborted", "AbortError"));
    },
  };
}
export type LiveStream = ReturnType<typeof liveStream>;

/** A whole answer at once. */
export function streamOf(...events: CopilotEvent[]): LiveStream {
  const stream = liveStream();
  events.forEach((event) => stream.send(event));
  stream.end();
  return stream;
}

export function answer(text: string, extra: Partial<Extract<CopilotEvent, { type: "answer" }>> = {}): CopilotEvent {
  return {
    type: "answer",
    text,
    based_on: [],
    looked_up: true,
    model: "standin/model:free",
    history: [{ role: "assistant", content: text }],
    ...extra,
  };
}

export function card(summary = "Move deal: Atlas renewal", change = `signed-${summary}`): CopilotCard {
  return {
    title: summary.split(":")[0],
    record: { kind: "deal", id: 12, name: summary.split(": ")[1] ?? "Atlas renewal" },
    fields: [
      { label: "Stage", from: "Proposal", to: "Won", mono: false },
      { label: "Probability", from: "50%", to: "100%", mono: true },
    ],
    notes: ["Moving to Won makes Maria Diaz, the main contact, a customer."],
    summary,
    change,
  };
}

type Reply = { status?: number; body?: unknown };

export function copilotApi({
  status = READY,
  onAsk = () => streamOf(answer("Hello")),
  onConfirm = async () => ({ body: { id: 12 } }),
}: {
  status?: CopilotStatus | (() => CopilotStatus);
  onAsk?: (body: { messages: { role: string; content?: string }[] }) => LiveStream;
  onConfirm?: (change: string) => Promise<Reply>;
} = {}) {
  const { calls, fetchMock } = mockApi(({ url }) =>
    url.pathname === "/api/settings" ? { body: { dashboard_range: "6m", theme: "light" } } : undefined,
  );
  const base = fetchMock.getMockImplementation()!;
  const asked: { messages: { role: string; content?: string | null }[] }[] = [];
  const confirmed: string[] = [];
  let statusChecks = 0;
  fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (url.pathname === "/api/copilot/status") {
      statusChecks += 1;
      return new Response(JSON.stringify(typeof status === "function" ? status() : status));
    }
    if (url.pathname === "/api/copilot/messages") {
      asked.push(body);
      const stream = onAsk(body);
      init?.signal?.addEventListener("abort", () => stream.abort());
      return new Response(stream.readable);
    }
    if (url.pathname === "/api/copilot/changes/confirm") {
      confirmed.push(body.change);
      const reply = await onConfirm(body.change);
      return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 });
    }
    return base(input, init);
  });
  return { calls, asked, confirmed, fetchMock, statusChecks: () => statusChecks };
}

function OpenPanel() {
  return useCopilot().open ? <CopilotPanel /> : null;
}

/** The top bar and the panel, on two pages, as the app lays them out. */
export function renderCopilot(queryClient: QueryClient = newQueryClient()) {
  return {
    queryClient,
    ...render(
      <Providers queryClient={queryClient} auth={fakeAuth()}>
        <MemoryRouter initialEntries={["/"]}>
          <CopilotProvider>
            <TopBar />
            <Routes>
              <Route path="/" element={<h1>Dashboard page</h1>} />
              <Route path="/deals" element={<h1>Deals page</h1>} />
              <Route path="*" element={<h1>Another page</h1>} />
            </Routes>
            <OpenPanel />
          </CopilotProvider>
        </MemoryRouter>
      </Providers>,
    ),
  };
}
