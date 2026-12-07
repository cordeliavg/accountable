import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, connectSession, errorMessage, NETWORK_MESSAGE, queryString, type SessionHooks } from "./client";

function respond(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
}

afterEach(() => vi.unstubAllGlobals());

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    return error as ApiError;
  }
  throw new Error("expected the call to fail");
}

describe("api client", () => {
  it("returns the JSON of a good answer", async () => {
    respond(200, { id: 1 });
    await expect(api("/api/x")).resolves.toEqual({ id: 1 });
  });

  it("turns an API error into a message plus an error for each field", async () => {
    respond(422, {
      error: {
        code: "validation_error",
        message: "Enter a name",
        fields: { name: "Enter a name", email: "Enter a valid email address" },
      },
    });
    const error = await failure(api("/api/contacts", { method: "POST", body: {} }));
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(422);
    expect(error.code).toBe("validation_error");
    expect(error.message).toBe("Enter a name");
    expect(error.fields).toEqual({ name: "Enter a name", email: "Enter a valid email address" });
    expect(errorMessage(error)).toBe("Enter a name");
  });

  it("explains when the server can't be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    const error = await failure(api("/api/x"));
    expect(error.code).toBe("network");
    expect(error.message).toMatch(/Can't reach the Accountable server/);
  });

  it("copes with an answer that isn't JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Bad gateway", { status: 502 })),
    );
    const error = await failure(api("/api/x"));
    expect(error.status).toBe(502);
    expect(error.message).toBe("The server answered 502");
  });

  it("sends JSON bodies and builds query strings", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    await api("/api/activities/1", { method: "PATCH", body: { follow_up_done: true } });
    expect(fetchMock).toHaveBeenCalledWith("/api/activities/1", {
      method: "PATCH",
      headers: expect.objectContaining({ "Content-Type": "application/json" }),
      body: '{"follow_up_done":true}',
    });
    expect(queryString({ q: "méxico", page: 2, empty: "", none: undefined })).toBe("?q=m%C3%A9xico&page=2");
  });

  describe("signed in (R47, R56)", () => {
    let disconnect: () => void = () => {};
    afterEach(() => disconnect());

    function hooks(overrides: Partial<SessionHooks> = {}) {
      const session: SessionHooks = { token: () => "token-1", renew: vi.fn(async () => "token-2"), expire: vi.fn() };
      Object.assign(session, overrides);
      disconnect = connectSession(session);
      return session;
    }

    function answers(...statuses: number[]) {
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: statuses.shift() }));
      vi.stubGlobal("fetch", fetchMock);
      return fetchMock;
    }

    const sentHeaders = (fetchMock: ReturnType<typeof answers>, call: number) =>
      (fetchMock.mock.calls[call] as unknown as [string, RequestInit])[1].headers as Record<string, string>;

    it("sends the person's token and the browser's time zone", async () => {
      hooks();
      const fetchMock = answers(200);
      await api("/api/deals");
      const headers = sentHeaders(fetchMock, 0);
      expect(headers.Authorization).toBe("Bearer token-1");
      expect(headers["X-Time-Zone"]).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    });

    it("renews the session once after a 401 and sends the request again", async () => {
      const session = hooks();
      const fetchMock = answers(401, 200);
      await expect(api("/api/deals")).resolves.toEqual({ ok: true });
      expect(session.renew).toHaveBeenCalledTimes(1);
      expect(sentHeaders(fetchMock, 1).Authorization).toBe("Bearer token-2");
      expect(session.expire).not.toHaveBeenCalled();
    });

    it("ends the session when the renewed token is refused too", async () => {
      const session = hooks();
      answers(401, 401);
      const error = await failure(api("/api/deals"));
      expect(error.status).toBe(401);
      expect(session.renew).toHaveBeenCalledTimes(1);
      expect(session.expire).toHaveBeenCalledTimes(1);
    });

    it("keeps the session when the renewal can't reach the sign-in service, and says so", async () => {
      const session = hooks({ renew: vi.fn(() => Promise.reject(new Error("unreachable"))) });
      const fetchMock = answers(401);
      const error = await failure(api("/api/deals"));
      expect([error.status, error.code, error.message]).toEqual([0, "network", NETWORK_MESSAGE]);
      expect(session.expire).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("gives up without sending again when the session can't be renewed", async () => {
      hooks({ renew: vi.fn(async () => undefined) });
      const fetchMock = answers(401);
      expect((await failure(api("/api/deals"))).status).toBe(401);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
