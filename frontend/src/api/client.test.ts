import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, errorMessage, queryString } from "./client";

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
      headers: { "Content-Type": "application/json" },
      body: '{"follow_up_done":true}',
    });
    expect(queryString({ q: "méxico", page: 2, empty: "", none: undefined })).toBe("?q=m%C3%A9xico&page=2");
  });
});
