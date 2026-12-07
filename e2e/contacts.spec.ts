/** Success criterion 3: the status filter, and each record page showing its linked records. */
import { test, expect, resetData } from "./fixtures";
import { table } from "./helpers";

test.beforeAll(async ({ request }) => resetData(request));

test("the status filter shows only that status", async ({ page }) => {
  await page.goto("/contacts");
  const filters = page.getByRole("group", { name: "Status" });
  await expect(filters.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
  for (const status of ["Lead", "Qualified", "Customer"]) {
    await filters.getByRole("button", { name: status }).click();
    await expect(filters.getByRole("button", { name: status })).toHaveAttribute("aria-pressed", "true");
    const pills = table(page, "Contacts").locator("tbody tr td:nth-child(6)");
    await expect(pills.first()).toHaveText(status);
    await expect.poll(async () => new Set(await pills.allInnerTexts())).toEqual(new Set([status]));
  }
  await page.reload();
  await expect(filters.getByRole("button", { name: "Customer" })).toHaveAttribute("aria-pressed", "true");
  await filters.getByRole("button", { name: "All" }).click();
  await expect(page.getByText("Showing 1–25 of 45")).toBeVisible();
});

test("an organization's page shows its contacts and deals, and adds linked ones", async ({ page }) => {
  await page.goto("/organizations?q=halden");
  await table(page, "Organizations").getByRole("link", { name: "Halden Logistics" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Halden Logistics" })).toBeVisible();
  const contacts = page.getByRole("region", { name: /Contacts/ });
  await expect(contacts.getByRole("link")).toHaveText(["Inés Vidal", "Marcus Lee"]);
  const deals = page.getByRole("region", { name: /Deals/ });
  await expect(deals.getByRole("link", { name: "Route planning licence" })).toBeVisible();
  await expect(deals.getByRole("link", { name: "Cold chain sensors" })).toBeVisible();

  await contacts.getByRole("button", { name: "Add contact" }).click();
  const form = page.getByRole("dialog", { name: "Add contact" });
  await expect(form.getByLabel("Organization")).toHaveValue(/\d+/);
  await form.getByLabel("Name").fill("Petra Lund");
  await form.getByRole("button", { name: "Add contact" }).click();
  await expect(contacts.getByRole("link", { name: "Petra Lund" })).toBeVisible();

  await deals.getByRole("button", { name: "Add deal" }).click();
  const dealForm = page.getByRole("dialog", { name: "Add deal" });
  await dealForm.getByLabel("Name").fill("Depot scanners");
  await dealForm.getByLabel("Main contact").selectOption({ label: "Petra Lund" });
  await dealForm.getByLabel("Value (US dollars)").fill("9000");
  await dealForm.getByRole("button", { name: "Add deal" }).click();
  await expect(deals.getByRole("link", { name: "Depot scanners" })).toBeVisible();
  // Record pages show cents (R40).
  await expect(deals.getByRole("listitem").filter({ hasText: "Depot scanners" })).toContainText("$9,000.00");
});

test("a contact's page shows the organization, deals and timeline", async ({ page }) => {
  await page.goto("/contacts?q=marcus");
  await table(page, "Contacts").getByRole("link", { name: "Marcus Lee" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Marcus Lee" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Details" }).getByRole("link", { name: "Halden Logistics" }),
  ).toBeVisible();
  const deals = page.getByRole("region", { name: /Deals/ });
  await expect(deals.getByRole("link", { name: "Route planning, year 2" })).toBeVisible();
  await expect(deals.getByRole("listitem").first()).toContainText(/\$[\d,]+\.\d{2}/); // cents (R40)
  await expect(page.getByRole("list", { name: "Timeline" }).getByText(/Became a customer: .* won/)).toBeVisible();
  await page.getByRole("region", { name: "Details" }).getByRole("link", { name: "Halden Logistics" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Halden Logistics" })).toBeVisible();
});

test("a deal's page shows its organization, main contact, stage, probability and close date", async ({ page }) => {
  await page.goto("/deals?q=telehealth");
  await table(page, "Deals").getByRole("link", { name: "Telehealth rollout" }).click();
  const details = page.getByRole("region", { name: "Details" });
  await expect(details.getByRole("link", { name: "Brightwater Clinics" })).toBeVisible();
  await expect(details.getByRole("link", { name: "Priya Raman" })).toBeVisible();
  await expect(details).toContainText("Proposal");
  await expect(details).toContainText("50%");
  await expect(details).toContainText("$74,000.00");
  await expect(details).toContainText("Expected close");
  await expect(page.getByRole("list", { name: "Timeline" }).locator("li").first()).toBeVisible();
});
