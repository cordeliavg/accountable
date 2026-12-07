/**
 * Success criterion 2: the three delete choices on an organization with contacts and
 * deals, and Cancel. A kept deal shows "No organization".
 */
import { test, expect, resetData } from "./fixtures";
import { dialog, expectFirstColumn, search, table, toast } from "./helpers";

test.beforeAll(async ({ request }) => resetData(request));

async function openDelete(page: import("@playwright/test").Page, organization: string) {
  await page.goto("/organizations");
  await search(page, "Organizations", organization);
  await table(page, "Organizations")
    .getByRole("button", { name: `Delete ${organization}` })
    .click();
  return dialog(page, `Delete ${organization}?`);
}

test("Cancel changes nothing", async ({ page }) => {
  const box = await openDelete(page, "Halden Logistics");
  await expect(box.getByRole("heading", { name: "Contacts (2)" })).toBeVisible();
  await box.getByRole("radio", { name: /Delete everything/ }).click();
  await box.getByRole("button", { name: "Cancel" }).click();
  await expect(box).toBeHidden();
  await page.reload();
  await expectFirstColumn(page, "Organizations", ["Halden Logistics"]);
});

test("Delete everything removes the organization, its contacts and its deals", async ({ page }) => {
  const box = await openDelete(page, "Halden Logistics");
  await expect(box.getByText("Marcus Lee")).toBeVisible();
  await expect(box.getByText("Cold chain sensors")).toBeVisible();
  await box.getByRole("radio", { name: /Delete everything/ }).click();
  await expect(
    box.getByText(/activities will be deleted because they belong only to records being deleted/),
  ).toBeVisible();
  const confirm = box.getByRole("button", { name: /^Delete \d+ records$/ });
  await confirm.click();
  await toast(page, /Deleted Halden Logistics and \d+ linked records/);

  await search(page, "Organizations", "halden");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  await page.goto("/contacts?q=marcus");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  await page.goto("/deals?q=route+planning");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
});

test("Delete only this record keeps the contacts and deals, unlinked", async ({ page }) => {
  const box = await openDelete(page, "Pinecrest Hotels");
  await box.getByRole("radio", { name: /Delete only this record/ }).click();
  await box.getByRole("button", { name: "Delete 1 record" }).click();
  await toast(page, "Deleted Pinecrest Hotels");

  await page.goto("/deals?q=guest+app");
  const row = table(page, "Deals").getByRole("row", { name: /Guest app rollout/ });
  await expect(row).toContainText("No organization");
  await row.getByRole("link", { name: "Guest app rollout" }).click();
  await expect(page.getByText("No organization").first()).toBeVisible();
  await page.goto("/contacts?q=will+thornton");
  await expect(table(page, "Contacts").getByRole("row", { name: /Will Thornton/ })).toContainText("No organization");

  // The kept deal asks for an organization the next time it's edited (Concern 1).
  await page.goto("/deals?q=guest+app");
  await table(page, "Deals").getByRole("button", { name: "Edit Guest app rollout" }).click();
  const edit = dialog(page, "Edit Guest app rollout");
  await expect(edit.getByText("This deal has no organization. Choose one to save it.")).toBeVisible();
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit.getByText("Choose an organization", { exact: true })).toBeVisible();
  await edit.getByLabel("Organization").selectOption({ label: "Bluefin Freight" });
  await edit.getByRole("button", { name: "Save" }).click();
  await toast(page, "Saved Guest app rollout");
  await expect(table(page, "Deals").getByRole("row", { name: /Guest app rollout/ })).toContainText("Bluefin Freight");
});

test("Choose which to delete deletes only the ticked records", async ({ page }) => {
  const box = await openDelete(page, "Ferrous Works");
  await box.getByRole("radio", { name: /Choose which to delete/ }).click();
  const ticks = box.getByRole("checkbox");
  await expect(ticks).toHaveCount(3 + 3); // Tom, Aisha, Greg; three deals
  for (const box_ of await ticks.all()) await expect(box_).not.toBeChecked();
  await box.getByRole("checkbox", { name: "Greg Novak" }).check();
  await box.getByRole("checkbox", { name: "Warehouse racking upgrade" }).check();
  await box.getByRole("button", { name: /^Delete \d+ records$/ }).click();
  await toast(page, /Deleted Ferrous Works and \d+ linked records/);

  await page.goto("/contacts?q=greg+novak");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  await page.goto("/deals?q=warehouse+racking");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  await page.goto("/contacts?q=tom+becker");
  await expect(table(page, "Contacts").getByRole("row", { name: /Tom Becker/ })).toContainText("No organization");
  await page.goto("/deals?q=machine+uptime");
  await expect(table(page, "Deals").getByRole("row", { name: /Machine uptime dashboard/ })).toContainText(
    "No organization",
  );
});

test("deleting from a record page goes back to the table", async ({ page }) => {
  await page.goto("/deals?q=front+desk");
  await table(page, "Deals").getByRole("link", { name: "Front desk tablets" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  const box = dialog(page, "Delete Front desk tablets?");
  await box.getByRole("radio", { name: /Delete everything/ }).click();
  await box.getByRole("button", { name: /^Delete \d+ records$/ }).click();
  await expect(page).toHaveURL(/\/deals$/);
  await toast(page, /Deleted Front desk tablets/);
});
