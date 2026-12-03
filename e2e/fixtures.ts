import { test as base, expect, type APIRequestContext } from "@playwright/test";

export { expect };

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

/**
 * Every test fails if the browser console shows an error, or if the page
 * asks for anything from the internet (the fonts and everything else are bundled).
 */
export const test = base.extend<{ guard: void; allowedConsoleErrors: RegExp[] }>({
  /** A test that forces a failure can allow the console error that failure causes. */
  allowedConsoleErrors: [[], { option: true }],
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
  const response = await request.post(`http://127.0.0.1:8100/api/test/reset`);
  expect(response.ok(), await response.text()).toBeTruthy();
}
