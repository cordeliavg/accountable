/** R49: each record says who added it and who last changed it, as two people see it. */
import { test, expect, resetData, SIGNED_OUT, signIn } from "./fixtures";
import { dialog, search, table, toast } from "./helpers";
import { LUIS } from "./people";

test.beforeAll(async ({ request }) => resetData(request));

test("Luis sees what Ana added, and both see Luis's change", async ({ page, browser, baseURL }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).first().click();
  const form = dialog(page, "Add organization");
  await form.getByLabel("Name").fill("Whitfield Analytics");
  await form.getByRole("button", { name: "Add organization" }).click();
  await toast(page, "Added Whitfield Analytics");
  await search(page, "Organizations", "whitfield analytics");
  await table(page, "Organizations").getByRole("link", { name: "Whitfield Analytics" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Whitfield Analytics" })).toBeVisible();
  await expect(page.getByText("Added by Ana Ruiz", { exact: true })).toBeVisible();
  const address = page.url();

  const luisContext = await browser.newContext({ baseURL, storageState: SIGNED_OUT });
  const luis = await luisContext.newPage();
  await luis.goto(address);
  await signIn(luis, LUIS);
  await expect(luis.getByText("Added by Ana Ruiz", { exact: true })).toBeVisible();
  await luis.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog(luis).getByLabel("Industry").fill("Data");
  await dialog(luis).getByRole("button", { name: "Save" }).click();
  await expect(luis.getByText("Added by Ana Ruiz · Last changed by Luis Ortega")).toBeVisible();
  await luisContext.close();

  await page.reload();
  await expect(page.getByText("Added by Ana Ruiz · Last changed by Luis Ortega")).toBeVisible();
});

test("a sample record says it came from the sample data, and its timeline says so too", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("link", { name: "Dana Whitfield" }).first().click();
  await expect(page.getByText("From the sample data", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Timeline" })
      .getByText(/· Sample data/)
      .first(),
  ).toBeVisible();
});

test("a note shows who logged it on the timeline", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("link", { name: "Dana Whitfield" }).first().click();
  await page.getByRole("button", { name: "Log activity" }).click();
  const form = dialog(page, "Log activity");
  await form.getByLabel("Description").fill("Called about the renewal");
  await form.getByRole("button", { name: "Log activity" }).click();
  const entry = page
    .getByRole("list", { name: "Timeline" })
    .getByRole("listitem")
    .filter({ hasText: "Called about the renewal" });
  await expect(entry).toContainText("· Ana Ruiz");
});
