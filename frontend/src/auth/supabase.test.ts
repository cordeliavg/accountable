import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseAuthClient, toAuthSession } from "./supabase";

const auth = {
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  refreshSession: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
};
const createClient = vi.fn();
createClient.mockReturnValue({ auth });

vi.mock("@supabase/supabase-js", async (original) => ({
  ...(await original<typeof import("@supabase/supabase-js")>()),
  createClient: (...args: unknown[]) => createClient(...args),
}));

const supabaseSession = {
  access_token: "access",
  user: { id: "u1", email: "ana@example.com", user_metadata: { display_name: " Ana Ruiz " } },
};

beforeEach(() => {
  vi.clearAllMocks();
  createClient.mockReturnValue({ auth });
});

describe("the Supabase sign-in client (R46)", () => {
  it("is made from the project's address and publishable key, and keeps the session", () => {
    supabaseAuthClient("https://ref.supabase.co", "sb_publishable_x");
    expect(createClient).toHaveBeenCalledWith("https://ref.supabase.co", "sb_publishable_x", {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  });

  it("reads the person from a session, by display name or else nothing", () => {
    expect(toAuthSession(supabaseSession as never)).toEqual({
      accessToken: "access",
      person: { id: "u1", email: "ana@example.com", displayName: "Ana Ruiz" },
    });
    const noName = { ...supabaseSession, user: { id: "u2", email: "sam@example.com", user_metadata: {} } };
    expect(toAuthSession(noName as never)?.person.displayName).toBeNull();
    expect(toAuthSession(null)).toBeNull();
  });

  it("tells a refused password from an unreachable service", async () => {
    const client = supabaseAuthClient("https://ref.supabase.co", "k");
    auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: new AuthApiError("Invalid", 400, "x") });
    expect(await client.signIn("a@b.c", "pw")).toEqual({ session: null, error: "credentials" });
    auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: new AuthRetryableFetchError("Failed", 0) });
    expect((await client.signIn("a@b.c", "pw")).error).toBe("unreachable");
    auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: new AuthApiError("Down", 503, "x") });
    expect((await client.signIn("a@b.c", "pw")).error).toBe("unreachable");
    auth.signInWithPassword.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await client.signIn("a@b.c", "pw")).error).toBe("unreachable");
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session: supabaseSession }, error: null });
    expect((await client.signIn("a@b.c", "pw")).session?.accessToken).toBe("access");
  });

  it("renews, reads the kept session and signs out of this browser", async () => {
    const client = supabaseAuthClient("https://ref.supabase.co", "k");
    auth.refreshSession.mockResolvedValueOnce({ data: { session: supabaseSession }, error: null });
    expect((await client.renew())?.accessToken).toBe("access");
    auth.refreshSession.mockResolvedValueOnce({ data: { session: null }, error: new AuthApiError("No", 400, "x") });
    expect(await client.renew()).toBeNull();
    auth.refreshSession.mockResolvedValueOnce({ data: { session: null }, error: new AuthRetryableFetchError("x", 0) });
    await expect(client.renew()).rejects.toThrow("Couldn't reach the sign-in service");
    auth.refreshSession.mockResolvedValueOnce({ data: { session: null }, error: new AuthApiError("Down", 503, "x") });
    await expect(client.renew()).rejects.toThrow("Couldn't reach the sign-in service");
    auth.getSession.mockResolvedValueOnce({ data: { session: null } });
    expect(await client.current()).toBeNull();
    await client.signOut();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("passes on renewals and the end of a session, and nothing else", () => {
    const unsubscribe = vi.fn();
    let callback: (event: string, session: unknown) => void = () => {};
    auth.onAuthStateChange.mockImplementation((cb) => {
      callback = cb;
      return { data: { subscription: { unsubscribe } } };
    });
    const listener = vi.fn();
    const stop = supabaseAuthClient("https://ref.supabase.co", "k").onChange(listener);
    callback("TOKEN_REFRESHED", supabaseSession);
    callback("SIGNED_OUT", null);
    callback("INITIAL_SESSION", supabaseSession);
    expect(listener.mock.calls.map(([event]) => event)).toEqual(["renewed", "signed_out"]);
    stop();
    expect(unsubscribe).toHaveBeenCalled();
  });
});
