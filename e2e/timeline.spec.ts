/**
 * Success criterion 5 (timelines): deal activity on the contact, the switch, the box,
 * and stage changes newest first. The dashboard parts are in dashboard.spec.ts.
 */
import { test, expect, resetData } from "./fixtures";
import { dialog, table, toast } from "./helpers";

test.beforeAll(async ({ request }) => resetData(request));

async function openDeal(page: import("@playwright/test").Page, name: string) {
  await page.goto(`/deals?q=${encodeURIComponent(name)}`);
  await table(page, "Deals").getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("a note with a follow-up on a deal shows on the deal and on the contact, and the switch hides it", async ({
  page,
}) => {
  await openDeal(page, "Loyalty program build");
  await page.getByRole("button", { name: "Log activity" }).click();
  const form = dialog(page, "Log activity");
  await expect(form.getByLabel(/Also show on the contact's timeline/)).toBeChecked();
  await form.getByLabel("Description").fill("Will wants the rewards tiers by Friday");
  await form.getByLabel("Follow-up date").fill("2099-01-15");
  await form.getByRole("button", { name: "Log activity" }).click();
  await toast(page, "Logged note");
  const dealTimeline = page.getByRole("list", { name: "Timeline" });
  await expect(dealTimeline.locator("li").first()).toContainText("Will wants the rewards tiers by Friday");
  await expect(dealTimeline.locator("li").first()).toContainText("Due Jan 15");

  await page.getByRole("region", { name: "Details" }).getByRole("link", { name: "Will Thornton" }).click();
  const contactTimeline = page.getByRole("list", { name: "Timeline" });
  const entry = contactTimeline.locator("li", { hasText: "Will wants the rewards tiers by Friday" });
  await expect(entry).toBeVisible();
  await expect(entry.getByRole("link", { name: "Loyalty program build" })).toBeVisible();

  await page.getByRole("switch").click();
  await expect(page.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await expect(entry).toBeHidden();
  await page.getByRole("switch").click();
  await expect(entry).toBeVisible();
});

test("unticking the box keeps the activity on the deal only", async ({ page }) => {
  await openDeal(page, "Multi-site licence");
  await page.getByRole("button", { name: "Log activity" }).click();
  const form = dialog(page, "Log activity");
  await form.getByRole("radio", { name: "Call" }).click();
  await form.getByLabel("Description").fill("Internal: legal review booked");
  await form.getByLabel(/Also show on the contact's timeline/).uncheck();
  await form.getByRole("button", { name: "Log activity" }).click();
  await toast(page, "Logged call");
  await expect(page.getByRole("list", { name: "Timeline" })).toContainText("Internal: legal review booked");
  await page.getByRole("region", { name: "Details" }).getByRole("link", { name: "Kofi Mensah" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Kofi Mensah" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Timeline" })).not.toContainText("Internal: legal review booked");
});

test("stage changes appear on the deal, newest first", async ({ page }) => {
  await openDeal(page, "Storefront analytics");
  for (const stage of ["proposal", "negotiation"]) {
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const form = dialog(page, "Edit Storefront analytics");
    await form.getByLabel("Stage").selectOption(stage);
    await form.getByRole("button", { name: "Save" }).click();
    await toast(page, "Saved Storefront analytics");
    await expect(form).toBeHidden();
  }
  const entries = page.getByRole("list", { name: "Timeline" }).locator("li");
  await expect(entries.nth(0)).toContainText("Moved from Proposal to Negotiation");
  await expect(entries.nth(1)).toContainText("Moved from Qualified to Proposal");
  await expect(page.getByRole("region", { name: "Details" })).toContainText("75%");
});

test("a note can be edited and deleted", async ({ page }) => {
  await openDeal(page, "Booking site redesign");
  await page.getByRole("button", { name: "Log activity" }).click();
  const log = dialog(page, "Log activity");
  await log.getByLabel("Description").fill("Lucía wants the rewards tiers by Friday");
  await log.getByLabel("Follow-up date").fill("2099-01-15");
  await log.getByRole("button", { name: "Log activity" }).click();
  await toast(page, "Logged note");
  const entry = page.getByRole("list", { name: "Timeline" }).locator("li", { hasText: "rewards tiers" });
  await entry.getByRole("button", { name: "Edit note" }).click();
  const form = dialog(page, "Edit activity");
  await form.getByLabel("Description").fill("Lucía wants the rewards tiers by Monday");
  await form.getByLabel("Follow-up done").check();
  await form.getByRole("button", { name: "Save" }).click();
  const edited = page.getByRole("list", { name: "Timeline" }).locator("li", { hasText: "by Monday" });
  await expect(edited).toContainText("Follow-up done");
  await edited.getByRole("button", { name: "Delete note" }).click();
  await dialog(page, "Delete this note?").getByRole("button", { name: "Delete" }).click();
  await toast(page, "Deleted the note");
  await expect(edited).toBeHidden();
});
