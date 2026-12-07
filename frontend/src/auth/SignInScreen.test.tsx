import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ANA, fakeAuth, sessionFor, type FakeAuth } from "../test/fakeAuth";
import { newQueryClient, Providers } from "../test/utils";
import { SignInScreen } from "./SignInScreen";
import type { SignInError } from "./supabase";

function renderScreen(auth: FakeAuth = fakeAuth(null)) {
  render(
    <Providers queryClient={newQueryClient()} auth={auth} session={null}>
      <SignInScreen />
    </Providers>,
  );
  return auth;
}

async function fillIn(email: string, password: string) {
  await userEvent.type(screen.getByLabelText("Email"), email);
  await userEvent.type(screen.getByLabelText("Password"), password);
}

describe("the sign-in screen (R46)", () => {
  it("has the heading, the two fields with the cursor in Email, and how to get access", () => {
    renderScreen();
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveFocus();
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(screen.getByText("New to Accountable? Ask whoever set it up for your team to add you.")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("signs in with Enter, sending the email without its spaces", async () => {
    const auth = renderScreen();
    await fillIn(" ana@example.com ", "a password{Enter}");
    expect(auth.signIn).toHaveBeenCalledWith("ana@example.com", "a password");
  });

  it.each<[SignInError, string]>([
    ["credentials", "That email and password don't match."],
    ["unreachable", "Couldn't reach the sign-in service. Check your internet connection and try again."],
  ])("says what went wrong (%s), keeps the email and clears the password", async (error, message) => {
    const auth = fakeAuth(null);
    auth.answers.signIn = { session: null, error };
    renderScreen(auth);
    await fillIn("ana@example.com", "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Email")).toHaveValue("ana@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("says Signing in… and can't be pressed again while it waits", async () => {
    const auth = fakeAuth(null);
    type Result = Awaited<ReturnType<FakeAuth["signIn"]>>;
    let finish: (value: Result) => void = () => {};
    auth.signIn = vi.fn(() => new Promise<Result>((resolve) => (finish = resolve)));
    renderScreen(auth);
    await fillIn("ana@example.com", "pw");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    const button = screen.getByRole("button", { name: "Signing in…" });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(auth.signIn).toHaveBeenCalledTimes(1);
    finish({ session: sessionFor(ANA), error: null });
    await waitFor(() => expect(auth.signIn).toHaveBeenCalledTimes(1));
  });
});
