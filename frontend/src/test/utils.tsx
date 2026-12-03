import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { vi } from "vitest";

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

export function renderWithProviders(
  ui: ReactElement,
  { path = "/", route = "/" }: { path?: string; route?: string } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={path} element={ui} />
            <Route path="*" element={<div data-testid="elsewhere" />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}
