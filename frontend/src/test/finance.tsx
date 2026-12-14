/**
 * The course's test helpers for the books screens in src/finance, copied from its test-utils.tsx
 * and given this app's pieces:
 * - its stand-in backend answers as this app's API does: an error is {"error": {"code", "message",
 *   "fields"}}, made from the course's own {detail, fields};
 * - the query defaults are this app's (main.tsx);
 * - signing in and out goes through this app's SessionProvider, with the fake sign-in client.
 */
import { QueryClient, QueryClientProvider, type DefaultOptions } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import { useSession } from "../auth/SessionProvider";

export const queryDefaults: DefaultOptions = { queries: { retry: false, refetchOnWindowFocus: false } };

export type Call = { method: string; path: string; body: unknown };

type Handler = (body: unknown) => { status?: number; body: unknown };

const CODES: Record<number, string> = { 404: "not_found", 422: "validation_error", 500: "server_error" };

/** The course's error body, {detail, fields}, as this app's API sends it. */
function errorBody(status: number, body: unknown) {
  const { detail, fields } = (body ?? {}) as { detail?: string; fields?: Record<string, string> };
  const message = detail ?? "Something went wrong.";
  return { error: { code: CODES[status] ?? "http_error", message, fields: fields ?? {} } };
}

function reply(status: number, body: unknown) {
  if (status === 204) return new Response(null, { status });
  return new Response(JSON.stringify(status >= 400 ? errorBody(status, body) : body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Stands in for the backend. Keys are "METHOD /path", without /api. Returns the calls made. */
export function mockApi(routes: Record<string, unknown | Handler>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const path = url.replace(/^\/api/, "");
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const route = routes[`${method} ${path}`];
    if (route === undefined) return reply(404, { detail: "No route in the test" });
    const answer = typeof route === "function" ? (route as Handler)(body) : { body: route };
    return reply(answer.status ?? 200, answer.body);
  });
  return calls;
}

/**
 * Keeps every save unanswered until released, on top of mockApi. The stand-in backend
 * answers at once, which would finish the first save before a second press could overlap it.
 */
export function holdSaves() {
  let release = () => undefined as void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const answer = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (init.method && init.method !== "GET") await held;
    return answer(url, init);
  });
  return release;
}

export function renderApp(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: queryDefaults });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

/**
 * Presses a button twice inside one act(), before React can redraw it as disabled, so only the
 * button's own ref guard can stop the second press (AGENTS.md). A double click is a tick apart
 * and passes without the guard.
 */
export function pressTwice(button: HTMLElement) {
  act(() => {
    // A real press focuses the button first.
    button.focus();
    button.click();
    button.click();
  });
}

export function user() {
  // Radix sets pointer-events on the body while a dialog is open.
  return userEvent.setup({ pointerEventsCheck: 0 });
}

/** Its children while someone is signed in, as App shows the signed-in app: each session mounts its own. */
export function SignedIn({ children }: { children: ReactNode }) {
  return useSession().status === "signed_in" ? children : null;
}

/** The first page of every organization, as the bill form's supplier picker reads them (finance/crm/queries.ts). */
export const EVERY_ORGANIZATION = "GET /organizations?sort=name&page=1&page_size=100";

/** Rows as this app's paged lists send them, all on one page. */
export function onePage<T>(items: T[]) {
  return { items, total: items.length, page: 1, page_size: 100 };
}
