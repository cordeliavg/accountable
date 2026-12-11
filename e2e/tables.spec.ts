/**
 * Success criterion 2: add, find, sort and edit in each table, and every change is
 * still there after a refresh. Restarts and `npm run seed` are proven in
 * test_startup.py and test_seed.py.
 */
import { test, expect, resetData } from "./fixtures";
import { dialog, expectFirstColumn, firstColumn, search, sortBy, table, toast } from "./helpers";

test.beforeAll(async ({ request }) => resetData(request));

test("organizations: add, search, sort, edit, and it lasts", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).first().click();
  const form = dialog(page, "Add organization");
  await form.getByLabel("Name").fill("Zephyr Ópticas");
  await form.getByLabel("Industry").fill("Retail");
  await form.getByLabel("Website").fill("zephyr.example");
  await form.getByRole("button", { name: "Add organization" }).click();
  await toast(page, "Added Zephyr Ópticas");

  await search(page, "Organizations", "opticas");
  await expect(table(page, "Organizations").getByRole("link", { name: "Zephyr Ópticas" })).toBeVisible();

  await search(page, "Organizations", "mexico");
  await expectFirstColumn(page, "Organizations", ["Casa Solana México"]);

  await search(page, "Organizations", "");
  await expect(table(page, "Organizations").locator("tbody tr").first()).toContainText("Alder & Finch Advisory");
  const ascending = await firstColumn(page, "Organizations");
  // The 22 sample organizations, with the suppliers, and the one this test adds.
  expect(ascending).toHaveLength(23);
  await sortBy(page, "Organizations", "Name");
  await expectFirstColumn(page, "Organizations", [...ascending].reverse());

  await table(page, "Organizations").getByRole("button", { name: "Edit Zephyr Ópticas" }).click();
  const edit = dialog(page, "Edit Zephyr Ópticas");
  await expect(edit.getByLabel("Website")).toHaveValue("zephyr.example");
  await edit.getByLabel("Industry").fill("Optical retail");
  await edit.getByRole("button", { name: "Save" }).click();
  await toast(page, "Saved Zephyr Ópticas");

  await page.reload();
  await expect(table(page, "Organizations").getByRole("row", { name: /Zephyr Ópticas/ })).toContainText(
    "Optical retail",
  );
});

test("contacts: add, search through the organization, sort, edit, and it lasts", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Add contact" }).first().click();
  const form = dialog(page, "Add contact");
  await form.getByLabel("Name").fill("Aaron Quiñones");
  await form.getByLabel("Email").fill("aaron@solana.example");
  await form.getByLabel("Organization").selectOption({ label: "Casa Solana México" });
  await form.getByRole("button", { name: "Add contact" }).click();
  await toast(page, "Added Aaron Quiñones");

  await search(page, "Contacts", "mexico");
  await expectFirstColumn(page, "Contacts", ["Aaron Quiñones", "Lucía Herrera", "Álvaro Méndez"], { sorted: true });

  await search(page, "Contacts", "quinones");
  await expectFirstColumn(page, "Contacts", ["Aaron Quiñones"]);

  await search(page, "Contacts", "");
  await expect(table(page, "Contacts").locator("tbody tr").first()).toContainText("Aaron Quiñones");
  await sortBy(page, "Contacts", "Name");
  await expect(table(page, "Contacts").locator("tbody tr").first()).toContainText("Zoe Adler");

  await page.reload();
  await expect(table(page, "Contacts").locator("tbody tr").first()).toContainText("Zoe Adler");
  await sortBy(page, "Contacts", "Name");
  await table(page, "Contacts").getByRole("button", { name: "Edit Aaron Quiñones" }).click();
  const edit = dialog(page, "Edit Aaron Quiñones");
  await edit.getByLabel("Job title").fill("Head of Purchasing");
  await edit.getByLabel("Status").selectOption("qualified");
  await edit.getByRole("button", { name: "Save" }).click();
  await toast(page, "Saved Aaron Quiñones");
  await page.reload();
  const row = table(page, "Contacts").getByRole("row", { name: /Aaron Quiñones/ });
  await expect(row).toContainText("Head of Purchasing");
  await expect(row).toContainText("Qualified");
});

test("deals: add, search by organization and contact, sort, edit, and it lasts", async ({ page }) => {
  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).first().click();
  const form = dialog(page, "Add deal");
  await form.getByLabel("Name").fill("Aardvark rollout");
  await form.getByLabel("Organization").selectOption({ label: "Casa Solana México" });
  await form.getByLabel("Main contact").selectOption({ label: "Lucía Herrera" });
  await form.getByLabel("Value (US dollars)").fill("12500.50");
  await form.getByLabel("Stage").selectOption("qualified");
  await expect(form.getByLabel("Probability (%)")).toHaveValue("25");
  await form.getByRole("button", { name: "Add deal" }).click();
  await toast(page, "Added Aardvark rollout");

  await search(page, "Deals", "mexico");
  await expectFirstColumn(page, "Deals", ["Aardvark rollout", "Booking site redesign", "Reservation system"], {
    sorted: true,
  });
  await search(page, "Deals", "lucia");
  await expectFirstColumn(page, "Deals", ["Aardvark rollout", "Booking site redesign"], { sorted: true });

  await search(page, "Deals", "");
  await sortBy(page, "Deals", "Value");
  await expect(table(page, "Deals").locator("tbody tr").first()).toContainText("$8,000");
  await sortBy(page, "Deals", "Value");
  await expect(table(page, "Deals").locator("tbody tr").first()).toContainText("$87,000");

  await page.goto("/deals");
  await table(page, "Deals").getByRole("button", { name: "Edit Aardvark rollout" }).click();
  const edit = dialog(page, "Edit Aardvark rollout");
  await expect(edit.getByLabel("Value (US dollars)")).toHaveValue("12500.50");
  await edit.getByLabel("Value (US dollars)").fill("15000");
  await edit.getByRole("button", { name: "Save" }).click();
  await toast(page, "Saved Aardvark rollout");
  await page.reload();
  await expect(table(page, "Deals").getByRole("row", { name: /Aardvark rollout/ })).toContainText("$15,000");
  await table(page, "Deals").getByRole("link", { name: "Aardvark rollout" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Aardvark rollout" })).toBeVisible();
  await expect(page.getByText("$15,000.00").first()).toBeVisible();
});

test("forms show errors beside the field and keep what was typed", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Add contact" }).first().click();
  const form = dialog(page, "Add contact");
  await form.getByLabel("Email").fill("not-an-email");
  await form.getByRole("button", { name: "Add contact" }).click();
  await expect(form.getByText("Enter a name")).toBeVisible();
  await expect(form.getByText("Enter a valid email address, such as name@example.com")).toBeVisible();
  await expect(form.getByLabel("Email")).toHaveValue("not-an-email");
  await page.keyboard.press("Escape");
  await expect(form).toBeHidden();
  await expect(page.getByRole("button", { name: "Add contact" }).first()).toBeFocused();
});

test("a search with no results offers to clear it, and paging works", async ({ page }) => {
  await page.goto("/deals");
  await search(page, "Deals", "zzzz nothing");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByText("Showing 1–25 of 53")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Showing 26–50 of 53")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Showing 51–53 of 53")).toBeVisible();
  await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
});
