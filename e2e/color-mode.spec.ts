/**
 * R45: the color mode toggle works on every section, is remembered after a reload, paints the
 * saved mode before the settings load, lets the database win, and goes back when a save fails.
 */
import type { Page } from "@playwright/test";
import { test, expect, resetData } from "./fixtures";
import { dialog, toast } from "./helpers";

// Each test starts light: the reset empties the settings table, and each test has a fresh browser.
test.beforeEach(async ({ request }) => resetData(request));

const PAGE_DARK = "rgb(4, 35, 46)";
const PAGE_LIGHT = "rgb(240, 244, 245)";
const BLACK = "rgb(0, 0, 0)";
const WHITE = "rgb(255, 255, 255)";

const SECTIONS = ["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"];

const background = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);

async function expectMode(page: Page, mode: "light" | "dark") {
  await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
  await expect.poll(() => background(page, "body")).toBe(mode === "dark" ? PAGE_DARK : PAGE_LIGHT);
}

const toggle = (page: Page, to: "light" | "dark") => page.getByRole("button", { name: `Switch to ${to} mode` });

test("the toggle switches to dark, and dark is remembered after a reload", async ({ page }) => {
  await page.goto("/");
  await expect(toggle(page, "dark")).toBeVisible();
  await expect.poll(() => background(page, "body")).toBe(PAGE_LIGHT);
  await expect.poll(() => background(page, ".panel")).toBe(WHITE);

  await toggle(page, "dark").click();
  await expectMode(page, "dark");
  await expect.poll(() => background(page, ".panel")).toBe(BLACK);
  await expect(toggle(page, "light")).toBeVisible();

  await page.reload();
  await expectMode(page, "dark");
  await expect(toggle(page, "light")).toBeVisible();
});

test("in dark mode every section, a dialog and a toast are dark, and each has the toggle", async ({ page }) => {
  await page.goto("/");
  await toggle(page, "dark").click();
  await expectMode(page, "dark");
  for (const section of SECTIONS) {
    await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: section }).click();
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expectMode(page, "dark");
    await expect(toggle(page, "light")).toBeVisible();
  }

  await page.goto("/organizations?q=halden");
  await page.getByRole("button", { name: "Edit Halden Logistics" }).click();
  const form = dialog(page, /Edit/);
  await expect.poll(() => form.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(BLACK);
  await form.getByRole("button", { name: "Save" }).click();
  await toast(page, "Saved Halden Logistics");
  await expect.poll(() => background(page, "[data-sonner-toast]")).toBe(BLACK);
});

test("toggling back gives light mode, still light after a reload", async ({ page }) => {
  await page.goto("/pipeline");
  await toggle(page, "dark").click();
  await expectMode(page, "dark");
  await toggle(page, "light").click();
  await expectMode(page, "light");
  await page.reload();
  await expectMode(page, "light");
  await expect(toggle(page, "dark")).toBeVisible();
});

test("with dark saved, the page is dark before the settings arrive", async ({ page }) => {
  await page.goto("/");
  await toggle(page, "dark").click();
  await expectMode(page, "dark");

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let asked = false;
  await page.route("**/api/settings", async (route) => {
    asked = true;
    await held;
    await route.continue();
  });
  await page.reload();
  await expect.poll(() => asked).toBe(true);
  // Only the script in index.html can have set this: the app applies the mode once the settings load.
  await expectMode(page, "dark");
  release();
  await expect(toggle(page, "light")).toBeVisible();
  await expectMode(page, "dark");
});

test("when the browser's copy and the database differ, the database wins", async ({ page }) => {
  await page.goto("/");
  await expectMode(page, "light");
  await page.evaluate(() => localStorage.setItem("accountable.colorMode", "dark"));
  await page.reload();
  await expectMode(page, "light");
  expect(await page.evaluate(() => localStorage.getItem("accountable.colorMode"))).toBe("light");
});

test.describe("when the save fails", () => {
  test.use({ allowedConsoleErrors: [/status of 500/] });

  test("the mode goes back and a message says why", async ({ page }) => {
    await page.route("**/api/settings", (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ error: { code: "server_error", message: "The database is busy", fields: {} } }),
          })
        : route.continue(),
    );
    await page.goto("/");
    await expectMode(page, "light");
    await toggle(page, "dark").click();
    await toast(page, "Couldn't save the color mode: The database is busy");
    await expectMode(page, "light");
    await expect(toggle(page, "dark")).toBeVisible();
  });
});
