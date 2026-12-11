/**
 * Success criterion 1: the app opens on the dashboard with sample data in every
 * section, every section opens with no console errors (the fixture checks), and the
 * fonts load from the app, not the internet.
 */
import { test, expect, resetData } from "./fixtures";

test.beforeAll(async ({ request }) => resetData(request));

const SECTIONS = ["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"];

test("the app opens on the dashboard, with sample data in every section", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Sections" });
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveClass(/active/);
  await expect(page.getByTestId("revenue-won")).not.toHaveText("$0");
  await expect(page.getByRole("list", { name: "Recent activity" }).locator("li")).toHaveCount(10);

  for (const name of SECTIONS) {
    await nav.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    if (name === "Organizations" || name === "Contacts" || name === "Deals") {
      await expect(page.getByRole("region", { name }).getByRole("table").locator("tbody tr")).toHaveCount(
        // The CRM's 16 organizations and the six suppliers the sample bills come from.
        name === "Organizations" ? 22 : 25,
      );
    }
    if (name === "Pipeline") {
      await expect(page.locator(".card").first()).toBeVisible();
      await expect(page.getByTestId("open-count")).toHaveText("24");
    }
  }
});

test("record pages open with no console errors", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("link", { name: "Halden Logistics" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Halden Logistics" })).toBeVisible();
  await page.getByRole("link", { name: "Marcus Lee" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Marcus Lee" })).toBeVisible();
  await page.getByRole("region", { name: /Deals/ }).getByRole("link", { name: "Route planning, year 2" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Route planning, year 2" })).toBeVisible();
});

test("an unknown address says so", async ({ page }) => {
  await page.goto("/nowhere");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
});

test("the fonts load from the app itself", async ({ page }) => {
  const fontUrls: string[] = [];
  page.on("response", (r) => {
    if (r.request().resourceType() === "font") fontUrls.push(r.url());
  });
  await page.goto("/");
  await expect(page.getByTestId("revenue-won")).toBeVisible();
  const loaded = await page.evaluate(async () => {
    const faces = async (font: string) => (await document.fonts.load(font)).length;
    return {
      sans: await faces('16px "Instrument Sans"'),
      serif: await faces('italic 16px "Instrument Serif"'),
      mono: await faces('16px "JetBrains Mono"'),
    };
  });
  expect(loaded.sans).toBeGreaterThan(0);
  expect(loaded.serif).toBeGreaterThan(0);
  expect(loaded.mono).toBeGreaterThan(0);
  expect(fontUrls.length).toBeGreaterThan(0);
  for (const url of fontUrls) expect(new URL(url).hostname).toBe("127.0.0.1");
});

test("at 1280 by 720 the top bar and every section fit, with nothing to scroll sideways (R74)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const path of ["/", "/organizations", "/deals", "/pipeline", "/quotes", "/invoices", "/bills", "/products"]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
    const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sideways, path).toBeLessThanOrEqual(0);
    const initials = await page.getByRole("button", { name: /^Account: / }).boundingBox();
    expect(initials!.x + initials!.width, path).toBeLessThanOrEqual(1280 - 32);
  }
});
