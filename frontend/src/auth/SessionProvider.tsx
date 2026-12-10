/**
 * The signed-in person's session (R46).
 *
 * - On start it reads the session the browser kept, so a person stays signed in through a
 *   refresh and a restart. supabase-js renews it without them noticing.
 * - The API client gets its token from here, and asks here to renew it after a 401.
 * - When the session can't be renewed, it has ended: the sign-in screen says so, and once the
 *   person signs in again they're on the same page, since the address never changed.
 * - Signing out ends the session and drops every record the page was holding.
 */
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { connectSession, sessionEnded } from "../api/client";
import { authClient, type AuthSession, type Person } from "./supabase";

export type SessionStatus = "loading" | "signed_out" | "signed_in";

export type SessionValue = {
  status: SessionStatus;
  person: Person | null;
  /** True when the session ended without the person signing out. */
  ended: boolean;
  signIn: ReturnType<typeof authClient>["signIn"];
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession needs a SessionProvider");
  return value;
}

function initialStatus(initial: AuthSession | null | undefined): SessionStatus {
  if (initial === undefined) return "loading";
  return initial ? "signed_in" : "signed_out";
}

/**
 * `initial` starts with a known session instead of reading the browser's, as the tests do;
 * the app leaves it out.
 */
export function SessionProvider({ children, initial }: { children: ReactNode; initial?: AuthSession | null }) {
  const client = authClient();
  const queryClient = useQueryClient();
  const [session, setSession] = useState<AuthSession | null>(initial ?? null);
  const [status, setStatus] = useState<SessionStatus>(initialStatus(initial));
  const [ended, setEnded] = useState(false);
  const current = useRef<AuthSession | null>(initial ?? null);
  // Whether to read the browser's session, decided once when the provider mounts.
  const readKeptSession = useRef(initial === undefined);
  const signingOut = useRef(false);
  const renewing = useRef<Promise<string | undefined> | null>(null);

  const show = useCallback((next: AuthSession | null, endedNow = false) => {
    if (!next && current.current) {
      // Whatever the ended session was doing is no longer anyone's: its replies say nothing, and
      // its messages, with any button on them such as Restore, go with it (R46).
      sessionEnded();
      toast.dismiss();
    }
    current.current = next;
    setSession(next);
    setStatus(next ? "signed_in" : "signed_out");
    if (next) setEnded(false);
    else if (endedNow) setEnded(true);
  }, []);

  const end = useCallback(() => {
    queryClient.clear();
    show(null, true);
  }, [queryClient, show]);

  useEffect(() => {
    let live = true;
    if (readKeptSession.current) {
      client.current().then(
        (kept) => live && show(kept),
        () => live && show(null),
      );
    }
    const stop = client.onChange((event, next) => {
      if (event !== "signed_out") show(next);
      else if (!signingOut.current && current.current) end();
    });
    return () => {
      live = false;
      stop();
    };
  }, [client, show, end]);

  useEffect(
    () =>
      connectSession({
        token: () => current.current?.accessToken,
        renew: () => {
          // Many requests can fail at once; they share one renewal.
          renewing.current ??= client
            .renew()
            .then((next) => {
              if (!next) {
                end();
                return undefined;
              }
              show(next);
              return next.accessToken;
            })
            .finally(() => (renewing.current = null));
          return renewing.current;
        },
        expire: end,
      }),
    [client, show, end],
  );

  const signOut = useCallback(async () => {
    signingOut.current = true;
    try {
      await client.signOut();
    } finally {
      signingOut.current = false;
      queryClient.clear();
      show(null);
    }
  }, [client, queryClient, show]);

  const signIn = useCallback<SessionValue["signIn"]>(
    async (email, password) => {
      const result = await client.signIn(email, password);
      if (result.session) show(result.session);
      return result;
    },
    [client, show],
  );

  const value = useMemo(
    () => ({ status, person: session?.person ?? null, ended, signIn, signOut }),
    [status, session, ended, signIn, signOut],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
