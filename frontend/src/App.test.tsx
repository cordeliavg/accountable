import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { mockApi } from "./test/utils";

afterEach(() => vi.unstubAllGlobals());

function renderApp(route: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const healthy = ({ url }: { url: URL }) => (url.pathname === "/api/health" ? { body: { status: "ok" } } : undefined);

describe("App", () => {
  it("shows the top bar and a page for each section", async () => {
    mockApi(healthy, ({ url }) =>
      url.pathname === "/api/deals" ? { body: { items: [], total: 0, page: 1, page_size: 25 } } : undefined,
    );
    renderApp("/deals");
    expect(screen.getByRole("navigation", { name: "Sections" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { level: 1, name: "Deals" })).toBeInTheDocument();
  });

  it("says when a page doesn't exist", () => {
    mockApi(healthy);
    renderApp("/nowhere");
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
  });

  it("says nothing about the server while it answers, and warns when it doesn't", async () => {
    mockApi(healthy);
    const first = renderApp("/nowhere");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    first.unmount();

    mockApi(({ url }) => (url.pathname === "/api/health" ? { status: 502 } : undefined));
    renderApp("/nowhere");
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the Accountable server");
  });
});
