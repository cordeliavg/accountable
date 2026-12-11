/**
 * Success criterion 2: the three delete choices on an organization with contacts and
 * deals, and Cancel. A kept deal shows "No organization". A deal with quotes is never
 * deleted (R97): Delete everything is off on its organization, and it can't be ticked.
 *
 * Since invoices, nearly every sample organization has an issued invoice billed to it, which
 * no choice can delete (R113), so the choices are tried on organizations each test adds, and
 * on Brightwater Clinics, the one sample organization with no invoices.
 */
import type { APIRequestContext } from "@playwright/test";

import { addLinkedDeal, addQuote, findProduct } from "./books";
import { API, test, expect, resetData } from "./fixtures";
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

async function post(request: APIRequestContext, route: string, data: object) {
  const reply = await request.post(`${API}/api${route}`, { data });
  expect(reply.ok(), `POST ${route}: ${await reply.text()}`).toBe(true);
  return (await reply.json()) as { id: number };
}

test("Cancel changes nothing", async ({ page }) => {
  const box = await openDelete(page, "Brightwater Clinics");
  await expect(box.getByRole("heading", { name: "Contacts (3)" })).toBeVisible();
  await box.getByRole("radio", { name: /Delete only this record/ }).click();
  await box.getByRole("button", { name: "Cancel" }).click();
  await expect(box).toBeHidden();
  await page.reload();
  await expectFirstColumn(page, "Organizations", ["Brightwater Clinics"]);
});

test("Delete everything is off while a deal it would delete has quotes, and says why (R97)", async ({ page }) => {
  const box = await openDelete(page, "Brightwater Clinics");
  const everything = box.getByRole("radio", { name: /Delete everything/ });
  await expect(everything).toBeDisabled();
  await expect(everything).toContainText(/Telehealth rollout has \d+ quotes?, so it can't be deleted\./);
  await box.getByRole("radio", { name: /Choose which to delete/ }).click();
  await expect(box.getByRole("checkbox", { name: /Telehealth rollout/ })).toBeDisabled();
  await box.getByRole("button", { name: "Cancel" }).click();
  await expect(box).toBeHidden();
});

test("an organization an issued invoice was billed to offers no choice, only Close (R113)", async ({ page }) => {
  await page.goto("/organizations");
  await search(page, "Organizations", "Ferrous Works");
  await table(page, "Organizations").getByRole("button", { name: "Delete Ferrous Works" }).click();
  const box = dialog(page, "Ferrous Works can't be deleted");
  // It sends bills too, so both hold it.
  await expect(box).toContainText(/Ferrous Works has \d+ invoices? and \d+ bills?, so it can't be deleted\./);
  await expect(box.getByRole("radio")).toHaveCount(0);
  await box.getByRole("button", { name: "Close" }).click();
  await expect(box).toBeHidden();
});

test("Delete everything removes the organization, its contacts and its deals", async ({ page, request }) => {
  const { deal } = await addLinkedDeal(request, "Storefront trial");
  await post(request, "/activities", { kind: "note", description: "Asked for a demo", deal_id: deal.id });
  const box = await openDelete(page, "Storefront trial Ltd");
  await expect(box.getByText("Storefront trial Contact")).toBeVisible();
  await box.getByRole("radio", { name: /Delete everything/ }).click();
  await expect(
    box.getByText(/activit(y|ies) will be deleted because (it belongs|they belong) only to records being deleted/),
  ).toBeVisible();
  const confirm = box.getByRole("button", { name: /^Delete \d+ records$/ });
  await confirm.click();
  await toast(page, /Deleted Storefront trial Ltd and \d+ linked records/);

  await search(page, "Organizations", "storefront trial");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  await page.goto("/contacts?q=storefront+trial+contact");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  await page.goto("/deals?q=storefront+trial");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
});

test("Delete only this record keeps the contacts and deals, unlinked", async ({ page, request }) => {
  await addLinkedDeal(request, "Guest kiosk");
  const box = await openDelete(page, "Guest kiosk Ltd");
  await box.getByRole("radio", { name: /Delete only this record/ }).click();
  await box.getByRole("button", { name: "Delete 1 record" }).click();
  await toast(page, "Deleted Guest kiosk Ltd");

  await page.goto("/deals?q=guest+kiosk");
  const row = table(page, "Deals").getByRole("row", { name: /Guest kiosk/ });
  await expect(row).toContainText("No organization");
  await row.getByRole("link", { name: "Guest kiosk", exact: true }).click();
  await expect(page.getByText("No organization").first()).toBeVisible();
  await page.goto("/contacts?q=guest+kiosk+contact");
  await expect(table(page, "Contacts").getByRole("row", { name: /Guest kiosk Contact/ })).toContainText(
    "No organization",
  );

  // The kept deal asks for an organization the next time it's edited (Concern 1).
  await page.goto("/deals?q=guest+kiosk");
  await table(page, "Deals").getByRole("button", { name: "Edit Guest kiosk" }).click();
  const edit = dialog(page, "Edit Guest kiosk");
  await expect(edit.getByText("This deal has no organization. Choose one to save it.")).toBeVisible();
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit.getByText("Choose an organization", { exact: true })).toBeVisible();
  await edit.getByLabel("Organization").selectOption({ label: "Bluefin Freight" });
  await edit.getByRole("button", { name: "Save" }).click();
  await toast(page, "Saved Guest kiosk");
  await expect(table(page, "Deals").getByRole("row", { name: /Guest kiosk/ })).toContainText("Bluefin Freight");
});

test("Choose which to delete deletes only the ticked records", async ({ page, request }) => {
  const { organization, deal: quoted } = await addLinkedDeal(request, "Uptime board", { stage: "proposal" });
  await post(request, "/contacts", { name: "Greta Novak", organization_id: organization.id });
  await post(request, "/deals", {
    name: "Uptime alerts",
    organization_id: organization.id,
    value_cents: 500_000,
    stage: "new",
  });
  const product = await findProduct(request, "Standard license, per user per year");
  await addQuote(request, quoted.id, [{ product_id: product.id, quantity: 1, unit_price_cents: 100_000 }]);

  const box = await openDelete(page, "Uptime board Ltd");
  await box.getByRole("radio", { name: /Choose which to delete/ }).click();
  const ticks = box.getByRole("checkbox");
  await expect(ticks).toHaveCount(2 + 2); // two contacts, two deals
  for (const tick of await ticks.all()) await expect(tick).not.toBeChecked();
  // The deal with a quote can't be ticked (R97).
  await expect(box.getByRole("checkbox", { name: /^Uptime board has 1 quote/ })).toBeDisabled();
  await box.getByRole("checkbox", { name: "Greta Novak" }).check();
  await box.getByRole("checkbox", { name: "Uptime alerts" }).check();
  await box.getByRole("button", { name: /^Delete \d+ records$/ }).click();
  await toast(page, /Deleted Uptime board Ltd and \d+ linked records/);

  await page.goto("/contacts?q=greta+novak");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  await page.goto("/deals?q=uptime+alerts");
  await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  await page.goto("/contacts?q=uptime+board+contact");
  await expect(table(page, "Contacts").getByRole("row", { name: /Uptime board Contact/ })).toContainText(
    "No organization",
  );
  await page.goto("/deals?q=uptime+board");
  await expect(table(page, "Deals").getByRole("row", { name: /Uptime board/ })).toContainText("No organization");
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
