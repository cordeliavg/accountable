import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { toast, Toaster } from "sonner";
import { api, sessionNumber } from "../api/client";
import { ANA, fakeAuth, sessionFor } from "../test/fakeAuth";
import { useSession as useSessionForTest } from "./SessionProvider";
import { mockApi, newQueryClient, Providers } from "../test/utils";

afterEach(() => vi.unstubAllGlobals());

const healthy = ({ url }: { url: URL }) => (url.pathname === "/api/health" ? { body: { ok: true } } : undefined);
const noDeals = ({ url }: { url: URL }) =>
  url.pathname === "/api/deals" ? { body: { items: [], total: 0, page: 1, page_size: 25 } } : undefined;

function renderApp(auth = fakeAuth(), queryClient = newQueryClient()) {
  render(
    <Providers queryClient={queryClient} auth={auth}>
      <MemoryRouter initialEntries={["/deals"]}>
        <App />
      </MemoryRouter>
    </Providers>,
  );
  return { auth, queryClient };
}

describe("the session (R46)", () => {
  it("when it can't be renewed, says the session has ended, then returns to the same page", async () => {
    mockApi(healthy, noDeals);
    const { auth } = renderApp();
    await screen.findByRole("heading", { level: 1, name: "Deals" });

    act(() => auth.emit("signed_out", null));
    expect(screen.getByRole("alert")).toHaveTextContent("Your session has ended. Sign in again.");

    await userEvent.type(screen.getByLabelText("Email"), "ana@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "pw{Enter}");
    expect(await screen.findByRole("heading", { level: 1, name: "Deals" })).toBeInTheDocument();
  });

  it("a 401 the session can't recover from ends it", async () => {
    mockApi(healthy, ({ url }) => (url.pathname === "/api/deals" ? { status: 401 } : undefined));
    const { auth } = renderApp();
    expect(await screen.findByText("Your session has ended. Sign in again.")).toBeInTheDocument();
    expect(auth.renew).toHaveBeenCalledTimes(1);
  });

  it("a renewal that can't reach the sign-in service keeps the person signed in", async () => {
    mockApi(healthy, ({ url }) => (url.pathname === "/api/deals" ? { status: 401 } : undefined));
    const auth = fakeAuth();
    auth.answers.renew = "unreachable";
    renderApp(auth);
    await vi.waitFor(() => expect(auth.renew).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("heading", { level: 1, name: "Deals" })).toBeInTheDocument();
    expect(screen.queryByText("Your session has ended. Sign in again.")).not.toBeInTheDocument();
  });

  it("a renewed session is used for the next request", async () => {
    const auth = fakeAuth();
    auth.answers.renew = sessionFor(ANA, "renewed-token");
    let refused = false;
    const { fetchMock } = mockApi(healthy, ({ url }) => {
      if (url.pathname !== "/api/deals") return undefined;
      if (!refused) {
        refused = true;
        return { status: 401 };
      }
      return { body: { items: [], total: 0, page: 1, page_size: 25 } };
    });
    renderApp(auth);
    await screen.findByRole("heading", { level: 1, name: "Deals" });
    await vi.waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(1));
    const last = fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit];
    expect((last[1].headers as Record<string, string>).Authorization).toBe("Bearer renewed-token");
  });

  it("signing out drops every record the page was holding", async () => {
    mockApi(healthy, noDeals);
    const queryClient = newQueryClient();
    queryClient.setQueryData(["deal", 7], { id: 7, name: "Secret deal" });
    const auth = fakeAuth();
    render(
      <Providers queryClient={queryClient} auth={auth}>
        <SignOutButton />
      </Providers>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(["deal", 7])).toBeUndefined();
    expect(screen.getByText("signed_out")).toBeInTheDocument();
  });

  it("an ended session takes its messages with it, and its later replies can tell (R46)", async () => {
    const auth = fakeAuth();
    render(
      <Providers queryClient={newQueryClient()} auth={auth}>
        <Toaster />
      </Providers>,
    );
    const during = sessionNumber();
    act(() => void toast.success("Product archived.", { action: { label: "Restore", onClick: () => {} } }));
    expect(await screen.findByText("Product archived.")).toBeInTheDocument();

    act(() => auth.emit("signed_out", null));

    await waitFor(() => expect(screen.queryByText("Product archived.")).toBeNull());
    expect(screen.queryByRole("button", { name: "Restore" })).toBeNull();
    expect(sessionNumber()).toBe(during + 1);
  });

  it("asks the API for nothing with no one signed in", async () => {
    const { fetchMock } = mockApi(noDeals);
    render(
      <Providers queryClient={newQueryClient()} auth={fakeAuth(null)} session={null}>
        <span />
      </Providers>,
    );
    await expect(api("/api/deals")).resolves.toBeDefined();
    const sent = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect((sent[1].headers as Record<string, string>).Authorization).toBeUndefined();
  });
});

function SignOutButton() {
  const { signOut, status } = useSessionForTest();
  return (
    <>
      <span>{status}</span>
      <button type="button" onClick={() => void signOut()}>
        Sign out
      </button>
    </>
  );
}
