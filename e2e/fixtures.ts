import { test as base, expect, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { ANA, type Person } from "./people";

export { expect };

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);
export const API = "http://127.0.0.1:8100";
/** Storage with no session in it, for a test that starts signed out. */
export const SIGNED_OUT = { cookies: [], origins: [] };

/** Signs in through the sign-in screen, which the page must be showing. */
export async function signIn(page: Page, person: Person) {
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(person.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
}

/** An access token for `person` from the stand-in, for calling the API directly. */
export async function tokenFor(request: APIRequestContext, person: Person): Promise<string> {
  const response = await request.post(`${API}/auth/v1/token?grant_type=password`, {
    data: { email: person.email, password: person.password },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()).access_token;
}

/**
 * Every test fails if the browser console shows an error, or if the page asks for anything
 * from the internet: the fonts are bundled, and sign-in goes to the stand-in, never Supabase.
 * Pages start signed in as Ana; `test.use({ storageState: SIGNED_OUT })` starts signed out.
 * `request` calls the API as Ana.
 */
export const test = base.extend<{ guard: void; allowedConsoleErrors: RegExp[] }, { signedInAsAna: string }>({
  /** A test that forces a failure can allow the console error that failure causes. */
  allowedConsoleErrors: [[], { option: true }],
  signedInAsAna: [
    async ({ browser }, use, workerInfo) => {
      const context = await browser.newContext({ baseURL: workerInfo.project.use.baseURL });
      const page = await context.newPage();
      await page.goto("/");
      await signIn(page, ANA);
      // Kept in memory, never written to a file, so no token sits in the working tree.
      const state = await context.storageState();
      await context.close();
      await use(state);
    },
    { scope: "worker" },
  ],
  storageState: async ({ signedInAsAna }, use) => use(signedInAsAna),
  request: async ({ playwright }, use) => {
    const plain = await playwright.request.newContext();
    const token = await tokenFor(plain, ANA);
    await plain.dispose();
    // The browser's time zone too, as the app sends it (R56), so a reset's sample data counts
    // from the same "today" as the pages do.
    const signedIn = await playwright.request.newContext({
      extraHTTPHeaders: {
        Authorization: `Bearer ${token}`,
        "X-Time-Zone": Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    });
    await use(signedIn);
    await signedIn.dispose();
  },
  guard: [
    async ({ page, allowedConsoleErrors }, use) => {
      const problems: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() !== "error") return;
        if (allowedConsoleErrors.some((pattern) => pattern.test(msg.text()))) return;
        problems.push(`console error: ${msg.text()}`);
      });
      page.on("pageerror", (err) => problems.push(`page error: ${err.message}`));
      page.on("request", (req) => {
        const url = new URL(req.url());
        if ((url.protocol === "http:" || url.protocol === "https:") && !LOCAL_HOSTS.has(url.hostname)) {
          problems.push(`request to the internet: ${req.url()}`);
        }
      });
      await use();
      expect(problems, problems.join("\n")).toEqual([]);
    },
    { auto: true },
  ],
});

/** Puts the sample data back. Each test file calls this in beforeAll. */
export async function resetData(request: APIRequestContext) {
  const response = await request.post(`${API}/api/test/reset`);
  expect(response.ok(), await response.text()).toBeTruthy();
}
