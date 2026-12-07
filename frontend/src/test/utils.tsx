import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { vi } from "vitest";
import { SessionProvider } from "../auth/SessionProvider";
import { setAuthClientForTests } from "../auth/supabase";
import type { AuthSession } from "../auth/supabase";
import { ANA, fakeAuth, sessionFor, type FakeAuth } from "./fakeAuth";

export const STAGES = [
  { key: "new", name: "New", probability: 10, closed: false },
  { key: "qualified", name: "Qualified", probability: 25, closed: false },
  { key: "proposal", name: "Proposal", probability: 50, closed: false },
  { key: "negotiation", name: "Negotiation", probability: 75, closed: false },
  { key: "won", name: "Won", probability: 100, closed: true },
  { key: "lost", name: "Lost", probability: 0, closed: true },
];

type Handler = (request: {
  method: string;
  url: URL;
  body: unknown;
}) => { status?: number; body?: unknown } | undefined;

/** A fake API: each handler may answer a request; the first answer wins. Records every call. */
export function mockApi(...handlers: Handler[]) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const base: Handler[] = [
    ({ url }) => (url.pathname === "/api/stages" ? { body: STAGES } : undefined),
    ({ url }) =>
      url.pathname === "/api/organizations"
        ? {
            body: {
              items: [
                { id: 1, name: "Acme" },
                { id: 2, name: "Bluefin Freight" },
              ],
              total: 2,
              page: 1,
              page_size: 100,
            },
          }
        : undefined,
    ({ url }) =>
      url.pathname === "/api/contacts"
        ? {
            body: {
              items: [{ id: 5, name: "Ana Lopez", organization: { id: 1, name: "Acme" } }],
              total: 1,
              page: 1,
              page_size: 50,
            },
          }
        : undefined,
  ];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path: url.pathname + url.search, body });
    for (const handler of [...handlers, ...base]) {
      const answer = handler({ method, url, body });
      if (answer) {
        return new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
          status: answer.status ?? 200,
        });
      }
    }
    return new Response(JSON.stringify({ error: { code: "not_found", message: "Not found", fields: {} } }), {
      status: 404,
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls, fetchMock };
}

/**
 * The providers the app runs in: data, and a session with a fake sign-in client. `session` is
 * who's signed in from the start (Ana by default, null for no one), or "kept" to read it from
 * the fake, as the app reads the session the browser kept.
 */
export function Providers({
  queryClient,
  auth,
  session = sessionFor(ANA),
  children,
}: {
  queryClient: QueryClient;
  auth: FakeAuth;
  session?: AuthSession | null | "kept";
  children: ReactNode;
}) {
  setAuthClientForTests(auth);
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider initial={session === "kept" ? undefined : session}>{children}</SessionProvider>
    </QueryClientProvider>
  );
}

export function newQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}

export function renderWithProviders(
  ui: ReactElement,
  {
    path = "/",
    route = "/",
    auth = fakeAuth(),
    session = sessionFor(ANA),
  }: { path?: string; route?: string; auth?: FakeAuth; session?: AuthSession | null } = {},
) {
  const queryClient = newQueryClient();
  return {
    queryClient,
    auth,
    ...render(
      <Providers queryClient={queryClient} auth={auth} session={session}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={path} element={ui} />
            <Route path="*" element={<div data-testid="elsewhere" />} />
          </Routes>
        </MemoryRouter>
      </Providers>,
    ),
  };
}
