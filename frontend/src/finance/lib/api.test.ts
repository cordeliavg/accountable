/**
 * The course's API client, made through this app's own (docs/specs/api.md, "Where the books
 * code meets this app"): its paths, its kinds of error, and this app's token, renewal and time zone.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { connectSession, NETWORK_MESSAGE } from "../../api/client";
import { api, ApiError, CONNECTION_MESSAGE, download, fetchFile, kindOf } from "./api";

type Sent = { url: string; headers: Record<string, string> };

function answer(...replies: { status: number; body?: unknown }[]): Sent[] {
  const sent: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      sent.push({ url, headers: init.headers as Record<string, string> });
      const { status, body } = replies.shift() ?? { status: 200, body: {} };
      return new Response(body === undefined ? null : JSON.stringify(body), { status });
    }),
  );
  return sent;
}

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    return error as ApiError;
  }
  throw new Error("expected the call to fail");
}

let disconnect = () => {};
afterEach(() => {
  disconnect();
  vi.unstubAllGlobals();
});

describe("the course's API client", () => {
  it("reaches the API under /api, with the token and the browser's time zone (R47, R56)", async () => {
    disconnect = connectSession({ token: () => "ana-token", renew: async () => undefined, expire: () => {} });
    const sent = answer({ status: 200, body: [{ id: 1 }] });
    await expect(api("/products")).resolves.toEqual([{ id: 1 }]);
    expect(sent[0].url).toBe("/api/products");
    expect(sent[0].headers.Authorization).toBe("Bearer ana-token");
    expect(sent[0].headers["X-Time-Zone"]).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it("renews the session once on a 401 and sends the request again", async () => {
    const renew = vi.fn(async () => "renewed-token");
    disconnect = connectSession({ token: () => "old-token", renew, expire: () => {} });
    const sent = answer({ status: 401 }, { status: 200, body: { id: 3 } });
    await expect(api("/products/3")).resolves.toEqual({ id: 3 });
    expect(renew).toHaveBeenCalledTimes(1);
    expect(sent.map((request) => request.headers.Authorization)).toEqual(["Bearer old-token", "Bearer renewed-token"]);
  });

  it("gives a field error its fields, from this app's error shape", async () => {
    answer({
      status: 422,
      body: {
        error: {
          code: "validation_error",
          message: "A product with this name already exists",
          fields: { name: "A product with this name already exists" },
        },
      },
    });
    const error = await failure(api("/products", { method: "POST", body: { name: "Pro license" } }));
    expect(error).toBeInstanceOf(ApiError);
    expect([error.kind, error.message, error.fields]).toEqual([
      "fields",
      "A product with this name already exists",
      { name: "A product with this name already exists" },
    ]);
  });

  it.each([
    [404, "missing"],
    [401, "signed-out"],
    [500, "server"],
    [503, "server"],
  ])("calls a %i %s", async (status, kind) => {
    answer({ status, body: { error: { code: "x", message: "Not this time", fields: {} } } }, { status });
    expect((await failure(api("/products/9"))).kind).toBe(kind);
  });

  it("calls a server it can't reach a lost connection, with this app's message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    const error = await failure(api("/products"));
    expect([error.kind, error.message]).toEqual(["connection", NETWORK_MESSAGE]);
    expect(CONNECTION_MESSAGE).toBe(NETWORK_MESSAGE);
    expect(kindOf(0)).toBe("connection");
  });

  it("lets a request stopped on purpose stop", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new DOMException("Stopped", "AbortError"))),
    );
    const stop = new AbortController();
    stop.abort();
    const error = await failure(api("/products", { signal: stop.signal }));
    expect(error).not.toBeInstanceOf(ApiError);
    expect((error as Error).name).toBe("AbortError");
  });
});

describe("files: a quote's PDF and the logo (R85, R99)", () => {
  it("reads a file's bytes under /api, with the token, renewing the session once on a 401", async () => {
    const renew = vi.fn(async () => "renewed-token");
    disconnect = connectSession({ token: () => "old-token", renew, expire: () => {} });
    const sent: Sent[] = [];
    const replies = [new Response(null, { status: 401 }), new Response("%PDF-1.4", { status: 200 })];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        sent.push({ url, headers: init.headers as Record<string, string> });
        return replies.shift() as Response;
      }),
    );
    const file = await fetchFile("/quotes/4/pdf");
    expect(await file.text()).toBe("%PDF-1.4");
    expect(renew).toHaveBeenCalledTimes(1);
    expect(sent.map((request) => [request.url, request.headers.Authorization])).toEqual([
      ["/api/quotes/4/pdf", "Bearer old-token"],
      ["/api/quotes/4/pdf", "Bearer renewed-token"],
    ]);
  });

  it("gives a refused file the course's kind of error, with this app's words", async () => {
    answer({
      status: 409,
      body: { error: { code: "http_error", message: "Add the company's name in Company settings first.", fields: {} } },
    });
    const error = await failure(fetchFile("/quotes/4/pdf"));
    expect([error.kind, error.message]).toEqual(["server", "Add the company's name in Company settings first."]);
  });

  it("saves a download under its name, and lets go of the file afterwards", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("%PDF-1.4", { status: 200 })),
    );
    const address = "blob:quote";
    const made = vi.spyOn(URL, "createObjectURL").mockReturnValue(address);
    const revoked = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect([this.href, this.download]).toEqual([address, "QT-0004.pdf"]);
    });
    try {
      await download("/quotes/4/pdf", "QT-0004.pdf");
      expect(clicked).toHaveBeenCalledTimes(1);
      expect(made).toHaveBeenCalledTimes(1);
      vi.runAllTimers();
      expect(revoked).toHaveBeenCalledWith(address);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});
