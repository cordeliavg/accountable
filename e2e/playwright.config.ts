import { defineConfig } from "@playwright/test";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The end-to-end tests start their own backend and frontend, on their own ports and
// with their own database, so they never touch the user's running app or data.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const API_PORT = 8100;
export const WEB_PORT = 5180;
const DB_PATH = path.join(os.tmpdir(), "accountable-e2e", "accountable-e2e.db");

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // A leftover test.only would silently skip every other test.
  forbidOnly: true,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  // On CI also an HTML report, which the workflow uploads when the run fails.
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never", outputFolder: path.join(ROOT, "playwright-report") }]]
    : [["list"]],
  outputDir: path.join(ROOT, "test-results"),
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "uv run --directory backend python -m accountable.serve",
      cwd: ROOT,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ACCOUNTABLE_API_PORT: String(API_PORT),
        ACCOUNTABLE_DB_PATH: DB_PATH,
        ACCOUNTABLE_TEST: "1",
        ACCOUNTABLE_LOG_LEVEL: "warning",
      },
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      // --bypass-lock: Vite 8 refuses a second dev server for the same project, and the
      // tests must run even while the user's own `npm run dev` is open.
      command: "npm run dev -w frontend -- --bypass-lock",
      cwd: ROOT,
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ACCOUNTABLE_WEB_PORT: String(WEB_PORT),
        ACCOUNTABLE_API_PORT: String(API_PORT),
      },
      stdout: "ignore",
      stderr: "pipe",
    },
  ],
});
