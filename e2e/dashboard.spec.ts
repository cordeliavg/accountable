/**
 * Success criteria 5 and 6: the dashboard's figures match the data for each range,
 * winning a deal and adding a follow-up show on it, and the range is remembered.
 */
import { test, expect, resetData } from "./fixtures";
import { card, column, drag } from "./drag";
import { dialog, table, toast } from "./helpers";

test.beforeAll(async ({ request }) => resetData(request));
test.use({ viewport: { width: 1440, height: 1500 } });

const dollars = (cents: number) => "$" + Math.round(cents / 100).toLocaleString("en-US");
const percent = (fraction: number | null) => (fraction === null ? "–" : `${Math.round(fraction * 100)}%`);

const RANGES = [
  { key: "3m", label: "3 months", phrase: "last 3 months" },
  { key: "6m", label: "6 months", phrase: "last 6 months" },
  { key: "12m", label: "12 months", phrase: "last 12 months" },
  { key: "ytd", label: "This year", phrase: "this year" },
];

test("for each range, the figures on screen match the API", async ({ page, request }) => {
  await page.goto("/");
  for (const range of RANGES) {
    await page.getByRole("radiogroup", { name: "Range" }).getByRole("radio", { name: range.label }).click();
    await expect(page.getByText(`Revenue won, ${range.phrase}`)).toBeVisible();
    const api = await (await request.get(`http://127.0.0.1:8100/api/dashboard?range=${range.key}`)).json();
    await expect(page.getByTestId("revenue-won")).toHaveText(dollars(api.revenue_won_cents));
    await expect(page.getByTestId("deals-won")).toHaveText(String(api.deals_won));
    await expect(page.getByTestId("win-rate")).toHaveText(percent(api.win_rate));
    await expect(page.getByTestId("open-pipeline")).toHaveText(dollars(api.pipeline.value_cents));
    await expect(page.getByTestId("expected-revenue")).toHaveText(dollars(api.pipeline.expected_cents));
    const bars = page.getByRole("figure", { name: "Deals won and lost by month" });
    for (const month of api.months) {
      // The screen reader summary lists every month's figures as text.
      await expect(bars).toContainText(`${month.won} won, ${month.lost} lost`);
    }
    const funnel = page.getByRole("img", { name: /^Sales funnel:/ });
    const label = (await funnel.getAttribute("aria-label")) ?? "";
    for (const step of api.funnel) expect(label).toContain(`from ${step.count} deals`);
  }
});

test("the range is remembered after a refresh", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "12 months" }).click();
  await expect(page.getByText("Revenue won, last 12 months")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.getByRole("radio", { name: "12 months" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Revenue won, last 12 months")).toBeVisible();
  await page.getByRole("radio", { name: "6 months" }).click();
  await expect(page.getByText("Revenue won, last 6 months")).toBeVisible();
});

test("winning a deal raises revenue won", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "3 months" }).click();
  await expect(page.getByText("Revenue won, last 3 months")).toBeVisible();
  const before = await (await request.get("http://127.0.0.1:8100/api/dashboard?range=3m")).json();
  await expect(page.getByTestId("revenue-won")).toHaveText(dollars(before.revenue_won_cents));

  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Pipeline" }).click();
  await drag(page, card(page, "Analytics enterprise tier"), card(page, "Route planning licence"), "above");
  await expect(column(page, "Won").locator(".card", { hasText: "Analytics enterprise tier" })).toBeVisible();
  await page.waitForLoadState("networkidle");

  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByTestId("revenue-won")).toHaveText(dollars(before.revenue_won_cents + 59_000_00));
  await expect(page.getByTestId("deals-won")).toHaveText(String(before.deals_won + 1));
  // The stage change and the contact becoming a customer happen together, newest first.
  const recent = page.getByRole("list", { name: "Recent activity" }).locator("li");
  await expect(recent.nth(0)).toContainText("Victor Hale became a customer: Analytics enterprise tier won");
  await expect(recent.nth(1)).toContainText("Analytics enterprise tier moved from Negotiation to Won");
});

test("a new follow-up appears on the dashboard, and Mark done removes it", async ({ page }) => {
  await page.goto("/deals?q=kitchen");
  await table(page, "Deals").getByRole("link", { name: "Kitchen inventory system" }).click();
  await page.getByRole("button", { name: "Log activity" }).click();
  const form = dialog(page, "Log activity");
  await form.getByRole("radio", { name: "Call" }).click();
  await form.getByLabel("Description").fill("Call Sam about the pilot sites");
  const soon = new Date(Date.now() + 2 * 86_400_000);
  const iso = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, "0")}-${String(soon.getDate()).padStart(2, "0")}`;
  await form.getByLabel("Follow-up date").fill(iso);
  await form.getByRole("button", { name: "Log activity" }).click();
  await toast(page, "Logged call");

  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Dashboard" }).click();
  const followUps = page.getByRole("region", { name: "Follow-ups" });
  await followUps.getByRole("button", { name: /Show all/ }).click();
  const item = followUps.locator("li", { hasText: "Call Sam about the pilot sites" });
  await expect(item).toBeVisible();
  await expect(item).toContainText("Kitchen inventory system");
  await expect(item).toContainText("Due ");
  await item.getByRole("checkbox", { name: "Mark done: Call Sam about the pilot sites" }).check();
  await toast(page, "Marked done");
  await expect(item).toBeHidden();
  await page.reload();
  await page
    .getByRole("region", { name: "Follow-ups" })
    .getByRole("button", { name: /Show all/ })
    .click();
  await expect(page.getByRole("region", { name: "Follow-ups" })).not.toContainText("Call Sam about the pilot sites");
});

test("follow-ups list overdue ones first, with the first 8 and Show all", async ({ page }) => {
  await page.goto("/");
  const followUps = page.getByRole("region", { name: "Follow-ups" });
  await expect(followUps.getByRole("list", { name: "Overdue follow-ups" }).locator("li")).toHaveCount(5);
  await expect(followUps.getByRole("checkbox")).toHaveCount(8);
  await expect(followUps.locator(".badge.late").first()).toContainText("Overdue");
  await followUps.getByRole("button", { name: "Show all (11)" }).click();
  await expect(followUps.getByRole("checkbox")).toHaveCount(11);
  await expect(followUps.getByRole("list", { name: "Follow-ups coming up" }).locator("li")).toHaveCount(6);
});

test("each chart has a tooltip and a summary for screen readers", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "6 months" }).click();
  const revenue = page.getByRole("figure", { name: "Revenue won by month" });
  await expect(revenue.locator("figcaption")).toContainText(/Revenue won by month: \w{3} \$/);
  const chart = revenue.locator(".recharts-wrapper");
  const box = (await chart.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height / 2);
  await expect(page.locator(".charttip")).toBeVisible();
  await expect(page.locator(".charttip")).toContainText(/\$[\d,]+/);

  const bars = page.getByRole("figure", { name: "Deals won and lost by month" });
  await expect(bars.locator("figcaption")).toContainText(/won, \d+ lost/);
  const barBox = (await bars.locator(".recharts-wrapper").boundingBox())!;
  await page.mouse.move(barBox.x + barBox.width * 0.6, barBox.y + barBox.height / 2);
  await expect(page.locator(".charttip").filter({ hasText: "Won:" })).toBeVisible();

  await expect(page.getByRole("img", { name: /^Open pipeline by stage:/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Sales funnel:/ })).toBeVisible();
  // The stacked bar and the funnel steps carry their exact values as tooltips too.
  await expect(page.locator(".stack > div").first()).toHaveAttribute("title", /\$[\d,]+/);
  await expect(page.locator(".fstep").first()).toHaveAttribute("title", /\$[\d,]+ from \d+ deals/);
});
