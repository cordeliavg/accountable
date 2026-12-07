/** R46: signed out, every page shows the sign-in screen; signed in, the page that was asked for. */
import { test, expect, SIGNED_OUT, signIn } from "./fixtures";
import { ANA } from "./people";

test.describe("signed out", () => {
  test.use({ storageState: SIGNED_OUT });

  for (const [path, heading] of [
    ["/", "Dashboard"],
    ["/organizations", "Organizations"],
    ["/contacts", "Contacts"],
    ["/deals", "Deals"],
    ["/pipeline", "Pipeline"],
  ]) {
    test(`${path} shows the sign-in screen, then that page after signing in`, async ({ page }) => {
      const apiCalls: string[] = [];
      page.on("request", (req) => {
        if (new URL(req.url()).pathname.startsWith("/api/") && !req.url().endsWith("/api/health")) {
          apiCalls.push(req.url());
        }
      });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Sections" })).toHaveCount(0);
      expect(apiCalls).toEqual([]);

      await signIn(page, ANA);
      await expect(page).toHaveURL(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    });
  }

  test.describe("with a wrong password", () => {
    // Supabase Auth refuses a wrong password with a 400, which Chrome logs as a failed load.
    test.use({ allowedConsoleErrors: [/status of 400 \(Bad Request\)/] });

    test("says so, keeps the email and clears the password", async ({ page }) => {
      await page.goto("/");
      await page.getByLabel("Email").fill(ANA.email);
      await page.getByLabel("Password").fill("not her password");
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByRole("alert")).toHaveText("That email and password don't match.");
      await expect(page.getByLabel("Email")).toHaveValue(ANA.email);
      await expect(page.getByLabel("Password")).toHaveValue("");
    });
  });

  test("signing out shows the sign-in screen, and going back shows no records", async ({ page }) => {
    // Its own session, so ending it leaves the other tests' alone.
    await page.goto("/organizations");
    await signIn(page, ANA);
    await expect(page.getByRole("link", { name: "Halden Logistics" })).toBeVisible();
    await page.goto("/deals");
    await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();

    await page.getByRole("button", { name: "Account: Ana Ruiz" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await expect(page.getByText("Halden Logistics")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  });

  test("the API refuses a request with no sign-in", async ({ playwright }) => {
    const anonymous = await playwright.request.newContext();
    const response = await anonymous.get("http://127.0.0.1:8100/api/organizations");
    expect(response.status()).toBe(401);
    expect((await response.json()).error.code).toBe("not_signed_in");
    await anonymous.dispose();
  });
});

test("a person stays signed in through a reload", async ({ page }) => {
  await page.goto("/deals");
  await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();
});
