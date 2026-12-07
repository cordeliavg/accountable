import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import type { AuthSession } from "./auth/supabase";
import { ANA, fakeAuth, sessionFor, type FakeAuth } from "./test/fakeAuth";
import { mockApi, newQueryClient, Providers } from "./test/utils";

afterEach(() => vi.unstubAllGlobals());

function renderApp(
  route: string,
  { auth = fakeAuth(), session = sessionFor(ANA) }: { auth?: FakeAuth; session?: AuthSession | null | "kept" } = {},
) {
  return render(
    <Providers queryClient={newQueryClient()} auth={auth} session={session}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
}

const healthy = ({ url }: { url: URL }) => (url.pathname === "/api/health" ? { body: { ok: true } } : undefined);
const noDeals = ({ url }: { url: URL }) =>
  url.pathname === "/api/deals" ? { body: { items: [], total: 0, page: 1, page_size: 25 } } : undefined;

describe("App", () => {
  it("shows the top bar and a page for each section", async () => {
    mockApi(healthy, noDeals);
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
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Can't reach the Accountable server. Check your internet connection and try again.",
    );
  });
});

describe("signed out (R46)", () => {
  it.each(["/", "/organizations", "/contacts/3", "/deals/7", "/pipeline", "/nowhere"])(
    "%s shows the sign-in screen and asks the API for nothing",
    async (route) => {
      const { calls } = mockApi(healthy);
      renderApp(route, { session: null });
      expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
      expect(screen.queryByRole("navigation", { name: "Sections" })).not.toBeInTheDocument();
      expect(calls).toEqual([]);
    },
  );

  it("after signing in, shows the page that was asked for", async () => {
    mockApi(healthy, noDeals);
    renderApp("/deals", { session: null });
    await userEvent.type(screen.getByLabelText("Email"), "ana@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "a password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Deals" })).toBeInTheDocument();
  });

  it("reads the session the browser kept, showing nothing until it has", async () => {
    mockApi(healthy, noDeals);
    const { container } = renderApp("/deals", { session: "kept" });
    expect(container).toBeEmptyDOMElement();
    expect(await screen.findByRole("heading", { level: 1, name: "Deals" })).toBeInTheDocument();
  });
});
