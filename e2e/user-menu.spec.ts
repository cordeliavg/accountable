/**
 * R45, R50, R51: the theme in the user menu. It changes every section at once, is remembered
 * for each person, paints before the settings load, follows the device with System, lets the
 * database win, and goes back when a save fails.
 */
import type { Browser, Page } from "@playwright/test";
import { test, expect, resetData, SIGNED_OUT, signIn } from "./fixtures";
import { dialog, toast } from "./helpers";
import { LUIS } from "./people";

// Each test starts from System: the reset puts everyone's settings back.
test.beforeEach(async ({ request }) => resetData(request));

const PAGE_DARK = "rgb(4, 35, 46)";
const PAGE_LIGHT = "rgb(240, 244, 245)";
const BLACK = "rgb(0, 0, 0)";
// --raised in dark mode (#14313B): the menu floats over panels, so it's a step lighter than black.
const RAISED_DARK = "rgb(20, 49, 59)";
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

async function openMenu(page: Page, name = "Account: Ana Ruiz") {
  await page.getByRole("button", { name }).click();
  return page.getByRole("menu");
}

/** Chooses a theme in the menu, once the saved theme has loaded and the choices can be used. */
async function choose(page: Page, theme: "Light" | "Dark" | "System", account?: string) {
  const menu = await openMenu(page, account);
  const choice = menu.getByRole("menuitemradio", { name: theme });
  await expect(choice).not.toHaveAttribute("data-disabled");
  await choice.click();
  await expect(menu).toHaveCount(0);
}

async function ticked(page: Page) {
  const menu = await openMenu(page);
  const name = await menu.getByRole("menuitemradio", { checked: true }).textContent();
  await page.keyboard.press("Escape");
  return name;
}

test("the menu shows who's signed in, and Dark is remembered after a reload", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "Account: Ana Ruiz" });
  await expect(button).toHaveText("AR");
  const menu = await openMenu(page);
  await expect(menu).toContainText("Ana Ruiz");
  await expect(menu).toContainText("ana@example.com");
  await expect(menu.getByRole("menuitemradio", { name: "System" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();

  await choose(page, "Dark");
  await expectMode(page, "dark");
  await page.reload();
  await expectMode(page, "dark");
  expect(await ticked(page)).toBe("Dark");
});

test("in dark mode every section, a dialog, a toast and the menu are dark", async ({ page }) => {
  await page.goto("/");
  await choose(page, "Dark");
  for (const section of SECTIONS) {
    await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: section }).click();
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expectMode(page, "dark");
  }
  const menu = await openMenu(page);
  await expect.poll(() => menu.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(RAISED_DARK);
  await page.keyboard.press("Escape");

  await page.goto("/organizations?q=halden");
  await page.getByRole("button", { name: "Edit Halden Logistics" }).click();
  const form = dialog(page, /Edit/);
  await expect.poll(() => form.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(BLACK);
  await form.getByRole("button", { name: "Save" }).click();
  await toast(page, "Saved Halden Logistics");
  await expect.poll(() => background(page, "[data-sonner-toast]")).toBe(BLACK);
});

test("System follows the device's light or dark setting as it changes", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/pipeline");
  await expectMode(page, "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expectMode(page, "light");

  await choose(page, "Dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expectMode(page, "dark");
  await choose(page, "System");
  await expectMode(page, "light");
});

test("with dark saved, the page is dark before the settings arrive", async ({ page }) => {
  await page.goto("/");
  await choose(page, "Dark");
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
  // Only the script in index.html can have set this: the app applies the theme once the settings load.
  await expectMode(page, "dark");
  release();
  expect(await ticked(page)).toBe("Dark");
  await expectMode(page, "dark");
});

test("when the browser's copy and the database differ, the database wins", async ({ page }) => {
  await page.goto("/");
  await expectMode(page, "light");
  await page.evaluate(() => localStorage.setItem("accountable.theme", "dark"));
  await page.reload();
  await expectMode(page, "light");
  expect(await page.evaluate(() => localStorage.getItem("accountable.theme"))).toBe("system");
});

test.describe("when the save fails", () => {
  test.use({ allowedConsoleErrors: [/status of 500/] });

  test("the theme goes back and a message says why", async ({ page }) => {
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
    await choose(page, "Dark");
    await toast(page, "Couldn't save the theme: The database is busy");
    await expectMode(page, "light");
    expect(await ticked(page)).toBe("System");
  });
});

async function signedInAs(browser: Browser, baseURL: string | undefined, path: string) {
  const context = await browser.newContext({ baseURL, storageState: SIGNED_OUT });
  const page = await context.newPage();
  await page.goto(path);
  await signIn(page, LUIS);
  return { context, page };
}

test("Ana's theme and range never change Luis's", async ({ page, browser, baseURL }) => {
  await page.goto("/");
  await choose(page, "Dark");
  await page.getByRole("radiogroup", { name: "Range" }).getByRole("radio", { name: /12/ }).click();
  await expect(page.getByRole("radio", { name: /12/ })).toHaveAttribute("aria-checked", "true");

  const luis = await signedInAs(browser, baseURL, "/");
  await expectMode(luis.page, "light");
  await expect(luis.page.getByRole("radio", { name: /6/ })).toHaveAttribute("aria-checked", "true");
  await choose(luis.page, "Light", "Account: Luis Ortega");
  await luis.context.close();

  await page.reload();
  await expectMode(page, "dark");
  await expect(page.getByRole("radio", { name: /12/ })).toHaveAttribute("aria-checked", "true");
});
