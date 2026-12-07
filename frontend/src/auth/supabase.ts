/**
 * Signing in with Supabase Auth (R46). supabase-js is used for this alone: signing in with a
 * password, renewing the session without the person noticing, and signing out. The browser
 * holds only the project's address and its publishable key, which Vite puts in at build time.
 *
 * The app talks to the small `AuthClient` below, never to supabase-js itself, so tests can
 * give it a fake with the same shape.
 */
import { createClient, isAuthRetryableFetchError, type Session } from "@supabase/supabase-js";

export type Person = { id: string; email: string; displayName: string | null };
export type AuthSession = { accessToken: string; person: Person };
export type SignInError = "credentials" | "unreachable";
export type SessionEvent = "signed_in" | "renewed" | "signed_out";

export interface AuthClient {
  /** The session kept in this browser, renewed first if it has expired. */
  current(): Promise<AuthSession | null>;
  signIn(email: string, password: string): Promise<{ session: AuthSession | null; error: SignInError | null }>;
  /**
   * A fresh session from the refresh token, or null when Supabase refuses to renew it. Rejects
   * when Supabase can't be reached: the session hasn't ended, it just couldn't be renewed yet.
   */
  renew(): Promise<AuthSession | null>;
  signOut(): Promise<void>;
  /** Calls `listener` when the session is renewed or ends; returns a function that stops it. */
  onChange(listener: (event: SessionEvent, session: AuthSession | null) => void): () => void;
}

function displayNameOf(metadata: Record<string, unknown> | undefined): string | null {
  const name = metadata?.display_name;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

export function toAuthSession(session: Session | null): AuthSession | null {
  if (!session) return null;
  const { user } = session;
  return {
    accessToken: session.access_token,
    person: { id: user.id, email: user.email ?? "", displayName: displayNameOf(user.user_metadata) },
  };
}

const EVENTS: Record<string, SessionEvent | undefined> = {
  SIGNED_IN: "signed_in",
  TOKEN_REFRESHED: "renewed",
  USER_UPDATED: "renewed",
  SIGNED_OUT: "signed_out",
};

/** A server error or no answer at all, rather than a refused email and password. */
function isUnreachable(error: { status?: number }): boolean {
  return isAuthRetryableFetchError(error) || !error.status || error.status >= 500;
}

export function supabaseAuthClient(url: string, publishableKey: string): AuthClient {
  const { auth } = createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  return {
    async current() {
      const { data } = await auth.getSession();
      return toAuthSession(data.session);
    },
    async signIn(email, password) {
      try {
        const { data, error } = await auth.signInWithPassword({ email, password });
        if (error) return { session: null, error: isUnreachable(error) ? "unreachable" : "credentials" };
        return { session: toAuthSession(data.session), error: null };
      } catch {
        return { session: null, error: "unreachable" };
      }
    },
    async renew() {
      const { data, error } = await auth.refreshSession();
      if (error && isUnreachable(error)) throw new Error("Couldn't reach the sign-in service");
      return error ? null : toAuthSession(data.session);
    },
    async signOut() {
      // "local" ends this browser's session at once, even with no network; Supabase is told too.
      await auth.signOut({ scope: "local" });
    },
    onChange(listener) {
      const { data } = auth.onAuthStateChange((event, session) => {
        const mapped = EVENTS[event];
        if (mapped) listener(mapped, toAuthSession(session));
      });
      return () => data.subscription.unsubscribe();
    },
  };
}

let client: AuthClient | undefined;

/** The app's one client, made on first use from the build's settings. */
export function authClient(): AuthClient {
  client ??= supabaseAuthClient(__SUPABASE_URL__, __SUPABASE_PUBLISHABLE_KEY__);
  return client;
}

/** For tests: use this client instead. */
export function setAuthClientForTests(fake: AuthClient | undefined) {
  client = fake;
}
