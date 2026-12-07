/**
 * The sign-in screen, shown at every address while signed out (R46). There's no sign-up and no
 * password reset: people are added in Supabase's dashboard.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Field, FormError } from "../components/forms/Field";
import { useSession } from "./SessionProvider";
import type { SignInError } from "./supabase";
import "./signin.css";

const MESSAGES: Record<SignInError, string> = {
  credentials: "That email and password don't match.",
  unreachable: "Couldn't reach the sign-in service. Check your internet connection and try again.",
};
const ENDED = "Your session has ended. Sign in again.";

export function SignInScreen() {
  const { signIn, ended } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const emailField = useRef<HTMLInputElement>(null);

  // The screen exists only to take these two fields, so the cursor starts in the first.
  useEffect(() => emailField.current?.focus(), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (waiting) return;
    setWaiting(true);
    setError(null);
    const result = await signIn(email.trim(), password);
    if (result.error) {
      setError(MESSAGES[result.error]);
      setPassword("");
      setWaiting(false);
    }
  }

  return (
    <main className="signin">
      <section className="signin-panel" aria-labelledby="signin-heading">
        <div className="brand signin-brand" aria-hidden="true">
          <span className="mark" />
          Accountable
        </div>
        <h1 id="signin-heading">Sign in</h1>
        <form onSubmit={submit} noValidate>
          <FormError message={error ?? (ended ? ENDED : undefined)} />
          <Field label="Email">
            <input
              type="email"
              name="email"
              autoComplete="username"
              ref={emailField}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Password">
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <button type="submit" className="btn signin-submit" disabled={waiting}>
            {waiting ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="signin-help">New to Accountable? Ask whoever set it up for your team to add you.</p>
      </section>
    </main>
  );
}
