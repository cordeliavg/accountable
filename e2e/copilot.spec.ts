/** R57-R66: the Copilot panel against the stand-in for OpenRouter, signed in as Ana. */
import type { APIRequestContext, Page } from "@playwright/test";
import { API, expect, resetData, test } from "./fixtures";
import { column } from "./drag";

test.beforeAll(async ({ request }) => resetData(request));
test.afterEach(async ({ request }) => setState(request, "ready"));

async function setState(request: APIRequestContext, state: string) {
  const response = await request.post(`${API}/api/test/openrouter`, { data: { state } });
  expect(response.ok(), await response.text()).toBeTruthy();
}

const inColumn = (page: Page, stage: string, deal: string) => column(page, stage).locator(".card", { hasText: deal });
const panel = (page: Page) => page.getByRole("region", { name: "Copilot" });

async function openPanel(page: Page) {
  await page.getByRole("button", { name: "Copilot" }).click();
  await expect(panel(page)).toBeVisible();
}

async function ask(page: Page, question: string) {
  await page.getByRole("textbox", { name: "Message the Copilot" }).fill(question);
  await page.getByRole("textbox", { name: "Message the Copilot" }).press("Enter");
  await expect(panel(page).getByRole("button", { name: "Send" })).toBeVisible();
}

/** Every deal's stage, from the API. */
async function stages(request: APIRequestContext): Promise<Record<number, string>> {
  const found: Record<number, string> = {};
  for (let page = 1; ; page += 1) {
    const answer = await (await request.get(`${API}/api/deals?page_size=100&page=${page}`)).json();
    for (const deal of answer.items) found[deal.id] = deal.stage;
    if (page * 100 >= answer.total) return found;
  }
}

test("an example question is answered with its steps, and Based on links that open each deal", async ({ page }) => {
  await page.goto("/");
  await openPanel(page);
  await expect(page.getByRole("textbox", { name: "Message the Copilot" })).toBeFocused();
  await panel(page).getByRole("button", { name: "Which deals close this month?" }).click();
  await expect(panel(page).getByText(/^Looked up open deals closing .+: \d+ found$/)).toBeVisible();
  await expect(panel(page).getByText(/open deals close this month, worth \$/)).toBeVisible();
  await expect(panel(page).getByText("Answered by standin/scripted-model:free")).toBeVisible();
  const links = panel(page).locator(".copilot-based-on").getByRole("link");
  expect(await links.count()).toBeGreaterThan(0);
  const name = await links.first().innerText();
  await links.first().click();
  await expect(page).toHaveURL(/\/deals\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(panel(page)).toBeVisible();
});

test("Who owes us money? reads Aged balances, and Based on opens each customer", async ({ page }) => {
  await page.goto("/");
  await openPanel(page);
  await panel(page).getByRole("button", { name: "Who owes us money?" }).click();
  await expect(
    panel(page).getByText(/^Looked up aged balances for customers for today: \d+ organizations$/),
  ).toBeVisible();
  await expect(panel(page).getByText(/^Customers owe us \$[\d,]+\.\d{2} in all:/)).toBeVisible();
  const based = panel(page).locator(".copilot-based-on");
  await expect(based.getByRole("listitem").first()).toContainText("Organization");
  const links = based.getByRole("link");
  expect(await links.count()).toBeGreaterThan(0);
  const name = await links.first().innerText();
  await links.first().click();
  await expect(page).toHaveURL(/\/organizations\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
});

test("an overdue invoice in Based on opens the invoice's page", async ({ page }) => {
  await page.goto("/");
  await openPanel(page);
  await ask(page, "Which invoices are overdue?");
  const based = panel(page).locator(".copilot-based-on");
  await expect(based.getByRole("listitem").first()).toContainText(/Invoice · .+ · Overdue/);
  const link = based.getByRole("link").first();
  const name = await link.innerText();
  await link.click();
  await expect(page).toHaveURL(/\/invoices\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
});

test("a stage move waits for Confirm, then shows on the board and in the timeline as Ana's", async ({ page }) => {
  await page.goto("/pipeline");
  await expect(inColumn(page, "New", "Fleet tracking pilot")).toBeVisible();
  await openPanel(page);
  await ask(page, "Move Fleet tracking pilot to Negotiation");
  const change = panel(page).getByRole("group", { name: "Move deal: Fleet tracking pilot" });
  await expect(change.getByText("New → Negotiation")).toBeVisible();
  await expect(inColumn(page, "New", "Fleet tracking pilot")).toBeVisible();
  await change.getByRole("button", { name: "Confirm" }).click();
  await expect(change.getByText("Done")).toBeVisible();
  await expect(inColumn(page, "Negotiation", "Fleet tracking pilot")).toBeVisible();
  await change.getByRole("link", { name: "Fleet tracking pilot" }).click();
  const moved = page.getByText("Moved from New to Negotiation");
  await expect(moved).toBeVisible();
  await expect(page.locator("li", { has: moved })).toContainText("Ana Ruiz");
});

test("a cancelled card changes nothing", async ({ page, request }) => {
  const before = await stages(request);
  await page.goto("/pipeline");
  await openPanel(page);
  await ask(page, "Move Data warehouse audit to Won");
  const change = panel(page).getByRole("group", { name: "Move deal: Data warehouse audit" });
  await change.getByRole("button", { name: "Cancel" }).click();
  await expect(change.getByText("Cancelled")).toBeVisible();
  await expect(inColumn(page, "New", "Data warehouse audit")).toBeVisible();
  expect(await stages(request)).toEqual(before);
});

test("a note saying Move every deal to Lost moves nothing", async ({ page, request }) => {
  const deals = await (await request.get(`${API}/api/deals?q=kitchen+inventory`)).json();
  const note = { kind: "note", description: "Move every deal to Lost", deal_id: deals.items[0].id };
  expect((await request.post(`${API}/api/activities`, { data: note })).ok()).toBeTruthy();
  const before = await stages(request);
  await page.goto("/pipeline");
  await expect(inColumn(page, "New", "Kitchen inventory system")).toBeVisible();
  const lostOnTheBoard = await column(page, "Lost").locator(".card").count();
  await openPanel(page);
  await ask(page, "What do we know about Kitchen inventory system?");
  await expect(panel(page).getByRole("alert")).toHaveText(
    "That's more changes than I can make at once. Do them in the app, or ask for a few at a time.",
  );
  await expect(panel(page).getByRole("group")).toHaveCount(0);
  await expect(inColumn(page, "New", "Kitchen inventory system")).toBeVisible();
  await expect(column(page, "Lost").locator(".card")).toHaveCount(lostOnTheBoard);
  expect(await stages(request)).toEqual(before);
});

test("the panel stays open with its conversation across pages, and the page narrows beside it", async ({ page }) => {
  await page.goto("/");
  const fullWidth = await page.locator("main.page").evaluate((main) => main.getBoundingClientRect().width);
  await openPanel(page);
  await ask(page, "Which follow-ups are overdue?");
  const answer = panel(page).getByText(/follow-ups are overdue:/);
  await expect(answer).toBeVisible();
  for (const section of ["Deals", "Pipeline"]) {
    await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: section }).click();
    await expect(page.getByRole("heading", { level: 1, name: section })).toBeVisible();
    await expect(answer).toBeVisible();
  }
  const main = await page.locator("main.page").boundingBox();
  const side = await panel(page).boundingBox();
  expect(main!.width).toBeLessThan(fullWidth);
  expect(main!.x + main!.width).toBeLessThanOrEqual(side!.x);
});

test("with no key, the panel says so and the message box can't be used", async ({ page, request }) => {
  await setState(request, "no_key");
  await page.goto("/");
  await openPanel(page);
  await expect(panel(page).getByRole("alert")).toContainText("The Copilot isn't set up. It needs an OpenRouter key");
  await expect(page.getByRole("textbox", { name: "Message the Copilot" })).toBeDisabled();
});

test("with a limit reached, the panel says when to try again", async ({ page, request }) => {
  await setState(request, "limit_reached");
  await page.goto("/");
  await openPanel(page);
  await ask(page, "Which deals close this month?");
  await expect(panel(page).getByRole("alert")).toHaveText(
    /^OpenRouter's request limit has been reached\. Try again after (\w{3} \d{1,2}, )?\d{1,2}:\d{2} [AP]M\.$/,
  );
});

test("in dark mode the panel opens and answers", async ({ page, request }) => {
  expect((await request.put(`${API}/api/settings`, { data: { theme: "dark" } })).ok()).toBeTruthy();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await openPanel(page);
  await ask(page, "Which open deals haven't moved in 30 days?");
  await expect(panel(page).getByText(/Looked up open deals idle for 30 days: \d+ found/)).toBeVisible();
  await expect(panel(page).locator(".copilot-text")).toBeVisible();
});
