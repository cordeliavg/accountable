/** R52: the top-bar search finds an organization, a contact and a deal by part of a name, in any case. */
import { test, expect, resetData } from "./fixtures";

test.beforeAll(async ({ request }) => resetData(request));

const box = (page: import("@playwright/test").Page) =>
  page.getByRole("combobox", { name: "Search organizations, contacts, deals and products" });

for (const [typed, group, name, heading] of [
  ["HALDEN log", "Organizations", "Halden Logistics", "Halden Logistics"],
  ["dana WHIT", "Contacts", "Dana Whitfield", "Dana Whitfield"],
  ["RACKING", "Deals", /racking/i, /racking/i],
] as const) {
  test(`"${typed}" finds ${group.toLowerCase()} and opens one`, async ({ page }) => {
    await page.goto("/");
    await box(page).fill(typed);
    const results = page.getByRole("listbox", { name: "Search results" });
    const option = results
      .getByRole("group", { name: new RegExp(group) })
      .getByRole("option", { name })
      .first();
    await option.click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(box(page)).toHaveValue("");
    await expect(results).toHaveCount(0);
  });
}

test("accents are ignored, and the keyboard opens a result", async ({ page }) => {
  await page.goto("/pipeline");
  await box(page).fill("mexico");
  await expect(page.getByRole("option", { name: /Casa Solana México/ })).toBeVisible();
  await box(page).press("ArrowDown");
  await box(page).press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Casa Solana México" })).toBeVisible();
});

test("says when nothing matches, and Escape closes then empties the box", async ({ page }) => {
  await page.goto("/");
  await box(page).fill("qqqzzz");
  await expect(page.getByText("No organizations, contacts, deals or products match “qqqzzz”.")).toBeVisible();
  await box(page).press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await box(page).press("Escape");
  await expect(box(page)).toHaveValue("");
});
