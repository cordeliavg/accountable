import type { APIRequestContext, Page } from "@playwright/test";

import { addIssuedInvoice, isoDay } from "./books";
import { API, expect, resetData, test } from "./fixtures";

// The Journal, the ledgers and the Accounting panels (J17 to J22, now R128-R132), on the sample
// data, copied from the course. Its changes, where this app differs on purpose: its sample data has
// no bills and fewer entries than a page, so beforeAll adds 130 payments on one invoice to make a
// second page; the searches and filters use invoices' words and Receivable, not a supplier's bills
// and Payable; this app's panels are black in dark mode, and its focus ring is a box-shadow
// (tokens.css); and a missing account says it doesn't exist, as this app's pages say.

test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ request }) => {
  await resetData(request);
  const { invoice } = await addIssuedInvoice(request, "Many payments", 1_000_000);
  for (let place = 0; place < 130; place += 1) {
    const reply = await request.post(`${API}/api/invoices/${invoice.id}/payments`, {
      data: { paid_on: isoDay(), amount_cents: 100, method: "card", reference: `P-${place}` },
    });
    expect(reply.ok(), await reply.text()).toBe(true);
  }
});

const PANEL = { light: "rgb(255, 255, 255)", dark: "rgb(0, 0, 0)" };

/** Whole cents as the app writes money: $1,250.00, and -$4,250.00 below zero. */
function dollars(cents: bigint) {
  const size = cents < 0n ? -cents : cents;
  const rest = size % 100n;
  const whole = ((size - rest) / 100n).toLocaleString("en-US");
  return `${cents < 0n ? "-" : ""}$${whole}.${String(rest).padStart(2, "0")}`;
}

type Entries = { total: number; entries: { entry_date: string; description: string; link: string }[] };

async function entries(request: APIRequestContext, query = "limit=100"): Promise<Entries> {
  const reply = await request.get(`${API}/api/books/entries?${query}`);
  expect(reply.ok()).toBe(true);
  return (await reply.json()) as Entries;
}

async function balance(request: APIRequestContext, key: string) {
  const reply = await request.get(`${API}/api/books/balances`);
  const { accounts } = (await reply.json()) as { accounts: { key: string; balance_cents: string }[] };
  return BigInt(accounts.find((account) => account.key === key)!.balance_cents);
}

function articles(page: Page) {
  return page.getByRole("region", { name: "Entries" }).getByRole("article");
}

function count(page: Page) {
  return page.getByRole("heading", { level: 1, name: "Journal" }).locator("xpath=following-sibling::span");
}

test("the Journal is full, newest first, with equal totals, and a document link opens its record", async ({
  page,
  request,
}) => {
  const { total, entries: newest } = await entries(request);
  expect(total).toBeGreaterThan(100);
  await page.goto("/accounting/journal");
  await expect(count(page)).toHaveText(`${total} entries`);
  await expect(articles(page)).toHaveCount(100);
  await expect(articles(page).first()).toContainText(newest[0].description);

  for (let place = 0; place < 5; place += 1) {
    const rows = articles(page).nth(place).getByRole("row");
    const totals = (await rows.last().getByRole("cell").allTextContents()).map((text) => text.trim());
    expect(totals[0]).toBe(totals[1]);
    expect(totals[0]).toMatch(/^\$[\d,]+\.\d\d$/);
  }

  const link = articles(page).locator('a[href^="/invoices/"]').first();
  const to = await link.getAttribute("href");
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${to}$`));
  await expect(page.getByRole("region", { name: "Accounting" })).toBeVisible();
});

test("the account, the dates and the search narrow it, stay in the address through a refresh, and clear", async ({
  page,
  request,
}) => {
  await page.goto("/accounting/journal");
  await expect(articles(page)).toHaveCount(100);
  await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(0);

  const filtered = page.waitForResponse((reply) => reply.url().includes("account=tax_payable"));
  await page.getByRole("combobox", { name: "Account" }).selectOption("tax_payable");
  await filtered;
  const taxed = await entries(request, "account=tax_payable&limit=1");
  await expect(page).toHaveURL(/\?account=tax_payable$/);
  await expect(count(page)).toHaveText(new RegExp(`^${taxed.total} of \\d+ entries$`));

  const searched = page.waitForResponse((reply) => reply.url().includes("q=issued"));
  await page.getByRole("searchbox", { name: "Search entries" }).fill("issued");
  await searched;
  await expect(page).toHaveURL(/account=tax_payable&q=issued$/);
  const found = await entries(request, "account=tax_payable&q=issued&limit=500");
  await expect(articles(page)).toHaveCount(Math.min(found.total, 100));
  // Each entry is labelled by its description and date; a Reversed chip is semibold too, so it's not read here.
  for (const label of await articles(page).evaluateAll((all) => all.map((one) => one.getAttribute("aria-label")))) {
    expect(label?.toLowerCase()).toContain("issued");
  }

  await page.reload();
  await expect(page).toHaveURL(/account=tax_payable&q=issued$/);
  await expect(page.getByRole("combobox", { name: "Account" })).toHaveValue("tax_payable");
  await expect(page.getByRole("searchbox", { name: "Search entries" })).toHaveValue("issued");
  await expect(articles(page)).toHaveCount(Math.min(found.total, 100));

  const from = isoDay(-60);
  const dated = page.waitForResponse((reply) => reply.url().includes(`from=${from}`));
  await page.getByLabel("From", { exact: true }).fill(from);
  await dated;
  const recent = await entries(request, `account=tax_payable&q=issued&from=${from}&limit=500`);
  await expect(articles(page)).toHaveCount(recent.total);
  if (recent.total === 0) await expect(page.getByText("No entries match.")).toBeVisible();

  await page.getByRole("button", { name: "Clear filters" }).first().click();
  await expect(page).toHaveURL(/\/accounting\/journal$/);
  await expect(page.getByRole("searchbox", { name: "Search entries" })).toHaveValue("");
  await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
  await expect(articles(page)).toHaveCount(100);
});

test("scrolling to the end loads the next page, and Load more does too from the keyboard", async ({
  page,
  request,
}) => {
  const { total } = await entries(request, "limit=1");
  await page.goto("/accounting/journal");
  await expect(page.getByText(`Showing 100 of ${total} entries`)).toBeVisible();

  await page.getByText(`Showing 100 of ${total} entries`).scrollIntoViewIfNeeded();
  await expect(articles(page)).toHaveCount(Math.min(total, 200));

  // Focusing the button scrolls it into view, and the page's own observer would then load the next page
  // and take the button away while it loads. So the button is tried on a fresh page whose observer never
  // reports, as for someone who can't scroll.
  await page.addInitScript(() => {
    window.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
  });
  await page.goto("/accounting/journal");
  await expect(articles(page)).toHaveCount(100);
  const more = page.getByRole("button", { name: "Load more" });
  await more.focus();
  await expect(more).not.toHaveCSS("box-shadow", "none");
  await page.keyboard.press("Enter");
  await expect(articles(page)).toHaveCount(Math.min(total, 200));
});

test("clicking an account opens its ledger, whose newest balance is the account's balance in the books", async ({
  page,
  request,
}) => {
  await page.goto("/accounting/journal");
  await articles(page).first().getByRole("link", { name: "Receivable" }).first().click();
  await expect(page).toHaveURL(/\/accounting\/accounts\/receivable$/);
  await expect(page.getByRole("heading", { level: 1, name: "Receivable" })).toBeVisible();
  await expect(
    page.getByRole("img", { name: /^Receivable balance at the end of each of the last 12 months/ }),
  ).toBeVisible();

  const cents = await balance(request, "receivable");
  await expect(page.getByTestId("balance")).toHaveText(dollars(cents));
  const lines = page.getByRole("region", { name: "Lines" }).getByRole("row");
  await expect(lines.nth(1).getByRole("cell").last()).toHaveText(dollars(cents));
  await expect(page.getByRole("link", { name: "All entries" })).toBeVisible();
});

test("every account's ledger ends at its balance in the books", async ({ page, request }) => {
  const reply = await request.get(`${API}/api/books/balances`);
  const { accounts } = (await reply.json()) as { accounts: { key: string; name: string; balance_cents: string }[] };
  for (const account of accounts) {
    await page.goto(`/accounting/accounts/${account.key}`);
    await expect(page.getByRole("heading", { level: 1, name: account.name })).toBeVisible();
    await expect(page.getByTestId("balance")).toHaveText(dollars(BigInt(account.balance_cents)));
  }
});

test("an unknown account says it doesn't exist", async ({ page }) => {
  await page.goto("/accounting/accounts/bank");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This account doesn't exist");
  await page.getByRole("link", { name: "Back to Journal" }).click();
  await expect(page).toHaveURL(/\/accounting\/journal$/);
});

for (const mode of ["light", "dark"] as const) {
  test(`the Journal and a ledger are on the panel colour in ${mode} mode, with the focus ring`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Account: Ana Ruiz" }).click();
    await page.getByRole("menuitemradio", { name: mode === "dark" ? "Dark" : "Light" }).click();

    await page.goto("/accounting/journal");
    await expect(articles(page).first()).toBeVisible();
    await expect(page.getByRole("region", { name: "Entries" })).toHaveCSS("background-color", PANEL[mode]);
    await page.getByRole("searchbox", { name: "Search entries" }).focus();
    await expect(page.getByRole("searchbox", { name: "Search entries" })).not.toHaveCSS("box-shadow", "none");

    await page.goto("/accounting/accounts/cash");
    await expect(page.getByTestId("balance")).toContainText("$");
    await expect(page.getByRole("region", { name: "Lines" })).toHaveCSS("background-color", PANEL[mode]);
    await expect(page.getByRole("region", { name: "Balance by month" })).toHaveCSS("background-color", PANEL[mode]);
  });
}

test("a sample invoice's and payment's Accounting panels are full", async ({ page, request }) => {
  const invoices = (await (await request.get(`${API}/api/invoices`)).json()) as {
    id: number;
    shows_as: string;
    total_cents: number;
    owed_cents: number;
  }[];
  const paid = invoices.find(
    (invoice) =>
      invoice.shows_as !== "draft" && invoice.shows_as !== "void" && invoice.owed_cents < invoice.total_cents,
  )!;
  await page.goto(`/invoices/${paid.id}`);
  const panel = page.getByRole("region", { name: "Accounting" });
  await expect(panel.getByRole("article")).toHaveCount(1);
  await page
    .getByRole("button", { name: /^Accounting for payment of/ })
    .first()
    .click();
  await expect(page.getByTestId("payment").first().getByRole("article").first()).toContainText("Payment received on");
});
