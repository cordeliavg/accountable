/** Success criterion 4: the pipeline board. */
import { test, expect, resetData } from "./fixtures";
import { card, cardNames, column, drag, pickUp } from "./drag";
import { dialog, table, toast } from "./helpers";

test.beforeAll(async ({ request }) => resetData(request));
// Tall enough that a whole column of sample deals is on screen to drag from and to.
test.use({ viewport: { width: 1440, height: 1500 } });

const money = (text: string) => Number(text.replace(/[^0-9.]/g, ""));
const dollars = (n: number) => "$" + n.toLocaleString("en-US");

test("dragging to another column changes the stage, probability and totals before the save returns", async ({
  page,
}) => {
  await page.goto("/pipeline");
  await expect(card(page, "Fleet tracking pilot")).toBeVisible();
  const expectedBefore = money(await page.getByTestId("open-expected").innerText());
  const valueBefore = await page.getByTestId("open-value").innerText();

  // Hold the save so the totals can be checked before it returns.
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/deals/*/move", async (route) => {
    await held;
    await route.continue();
  });

  await drag(page, card(page, "Fleet tracking pilot"), card(page, "Route planning, year 2"));
  const moved = column(page, "Qualified").locator(".card", { hasText: "Fleet tracking pilot" });
  await expect(moved).toContainText("25% likely");
  // $24,000 from 10% to 25% adds $3,600 of expected revenue; the total value stays the same.
  await expect(page.getByTestId("open-expected")).toHaveText(dollars(expectedBefore + 3600));
  await expect(page.getByTestId("open-value")).toHaveText(valueBefore);
  release();
  await page.unrouteAll({ behavior: "wait" });
  await page.waitForLoadState("networkidle");

  await page.goto("/deals?q=fleet+tracking");
  const row = table(page, "Deals").getByRole("row", { name: /Fleet tracking pilot/ });
  await expect(row).toContainText("Qualified");
  await expect(row).toContainText("25%");
});

test("dragging within a column keeps the order after a refresh", async ({ page }) => {
  await page.goto("/pipeline");
  const proposal = column(page, "Proposal");
  await expect(proposal.locator(".card").first()).toBeVisible();
  const before = await cardNames(proposal);
  const last = before[before.length - 1];
  await drag(page, card(page, last), card(page, before[0]), "above");
  const expected = [last, ...before.slice(0, -1)];
  await expect.poll(() => cardNames(proposal)).toEqual(expected);
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect.poll(() => cardNames(column(page, "Proposal"))).toEqual(expected);
});

test("dragging with the keyboard, and Escape cancels", async ({ page }) => {
  await page.goto("/pipeline");
  const negotiation = column(page, "Negotiation");
  await expect(negotiation.locator(".card").first()).toBeVisible();
  const before = await cardNames(negotiation);

  // Escape puts the card back and saves nothing.
  await pickUp(page, card(page, before[0]));
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(page.locator(".card.lifted")).toHaveCount(0);
  await expect.poll(() => cardNames(negotiation)).toEqual(before);

  // Space, an arrow key and Space moves the card down one place.
  await pickUp(page, card(page, before[0]));
  await page.keyboard.press("ArrowDown");
  // The card below slides up to make room; then the drop lands in the new place.
  await expect(card(page, before[1])).toHaveAttribute("style", /translate3d\(0px, -\d/);
  await page.keyboard.press("Space");
  const expected = [before[1], before[0], ...before.slice(2)];
  await expect.poll(() => cardNames(negotiation)).toEqual(expected);
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect.poll(() => cardNames(column(page, "Negotiation"))).toEqual(expected);

  // Enter opens the deal.
  await card(page, before[1]).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: before[1] })).toBeVisible();
});

test("dragging to Won sets the close date to today and makes the contact a customer", async ({ page }) => {
  await page.goto("/contacts?q=kofi");
  await expect(table(page, "Contacts").getByRole("row", { name: /Kofi Mensah/ })).toContainText("Qualified");
  await page.goto("/pipeline");
  await drag(page, card(page, "Multi-site licence"), card(page, "Route planning licence"), "above");
  const won = column(page, "Won").locator(".card", { hasText: "Multi-site licence" });
  await expect(won).toBeVisible();
  const today = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  await expect(won).toContainText(today);
  await page.waitForLoadState("networkidle");
  await page.goto("/contacts?q=kofi");
  await expect(table(page, "Contacts").getByRole("row", { name: /Kofi Mensah/ })).toContainText("Customer");
  await table(page, "Contacts").getByRole("link", { name: "Kofi Mensah" }).click();
  await expect(page.getByRole("list", { name: "Timeline" })).toContainText("Became a customer: Multi-site licence won");
});

test("Add deal in a column puts the new deal at the top of that column", async ({ page }) => {
  await page.goto("/pipeline");
  await column(page, "Negotiation").getByRole("button", { name: "+ Add deal" }).click();
  const form = dialog(page, "Add deal");
  await expect(form.getByLabel("Stage")).toHaveValue("negotiation");
  await form.getByLabel("Name").fill("Night shift rollout");
  await form.getByLabel("Organization").selectOption({ label: "Kestrel Components" });
  await form.getByLabel("Value (US dollars)").fill("40000");
  await form.getByRole("button", { name: "Add deal" }).click();
  await toast(page, "Added Night shift rollout");
  await expect.poll(async () => (await cardNames(column(page, "Negotiation")))[0]).toBe("Night shift rollout");
});

test("late cards stand out, a click opens the deal, and View all in Deals is filtered", async ({ page }) => {
  await page.goto("/pipeline");
  const late = page.locator(".card.islate");
  await expect(late).toHaveCount(3);
  await expect(late.first()).toContainText("Late");
  await expect(late.first()).toContainText("Was due");

  await card(page, "Telehealth rollout").click();
  await expect(page.getByRole("heading", { level: 1, name: "Telehealth rollout" })).toBeVisible();

  await page.goto("/pipeline");
  await column(page, "Won").getByRole("link", { name: "View all in Deals" }).click();
  await expect(page).toHaveURL(/\/deals\?stage=won/);
  await expect(page.getByRole("combobox", { name: "Stage" })).toHaveValue("won");
  await expect(table(page, "Deals").locator("tbody tr").first()).toBeVisible();
  const stages = await table(page, "Deals").locator("tbody tr td:nth-child(4)").allInnerTexts();
  expect(new Set(stages)).toEqual(new Set(["Won"]));
});

test("board search shows only matching cards and keeps the totals", async ({ page }) => {
  await page.goto("/pipeline");
  await expect(page.locator(".card").first()).toBeVisible();
  const value = await page.getByTestId("open-value").innerText();
  await page.getByRole("searchbox", { name: "Search deals on the board" }).fill("mexico");
  await expect(page.locator(".card")).toHaveCount(1);
  await expect(page.locator(".card")).toContainText("Booking site redesign");
  await expect(page.getByTestId("open-value")).toHaveText(value);
});

test.describe("when the save fails", () => {
  test.use({ allowedConsoleErrors: [/status of 500/] });

  test("the card goes back and a message says why", async ({ page }) => {
    await page.route("**/api/deals/*/move", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "server_error", message: "The database is busy", fields: {} } }),
      }),
    );
    await page.goto("/pipeline");
    await expect(column(page, "New").locator(".card").first()).toBeVisible();
    const before = await cardNames(column(page, "New"));
    await drag(page, card(page, before[0]), card(page, "POS replacement"), "above");
    await toast(page, "Couldn't move the deal: The database is busy");
    await expect.poll(() => cardNames(column(page, "New"))).toEqual(before);
    await expect(column(page, "Lost").locator(".card", { hasText: before[0] })).toHaveCount(0);
  });
});
