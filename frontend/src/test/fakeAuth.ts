/** A stand-in for the Supabase sign-in client, for tests. Nothing reaches the network. */
import { vi } from "vitest";
import type { AuthClient, AuthSession, Person, SessionEvent, SignInError } from "../auth/supabase";

export const ANA: Person = { id: "ana-id", email: "ana@example.com", displayName: "Ana Ruiz" };
export const SAM: Person = { id: "sam-id", email: "sam@example.com", displayName: null };

export function sessionFor(person: Person, accessToken = `token-for-${person.id}`): AuthSession {
  return { accessToken, person };
}

export type FakeAuth = AuthClient & {
  /** Tells the app the session changed, as supabase-js does. */
  emit(event: SessionEvent, session: AuthSession | null): void;
  /** `renew: "unreachable"` makes renewing fail as when Supabase can't be reached. */
  answers: {
    signIn: { session: AuthSession | null; error: SignInError | null };
    renew: AuthSession | null | "unreachable";
  };
};

export function fakeAuth(signedIn: AuthSession | null = sessionFor(ANA)): FakeAuth {
  const listeners = new Set<(event: SessionEvent, session: AuthSession | null) => void>();
  const fake: FakeAuth = {
    answers: { signIn: { session: sessionFor(ANA), error: null }, renew: null },
    current: vi.fn(async () => signedIn),
    signIn: vi.fn(async () => fake.answers.signIn),
    renew: vi.fn(async () => {
      if (fake.answers.renew === "unreachable") throw new Error("Couldn't reach the sign-in service");
      return fake.answers.renew;
    }),
    signOut: vi.fn(async () => {}),
    onChange: vi.fn((listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
    emit: (event, session) => listeners.forEach((listener) => listener(event, session)),
  };
  return fake;
}
