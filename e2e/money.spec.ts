import { API, expect, resetData, test } from "./fixtures";

// The dashboard's Money section (R221 to R229) and its cash flow row (R142 to R163), on the sample
// data, its figures read from the API they come from. The course's own checks were spread over its
// invoices and bills specs, on its own sample; here they're one file on this app's.

test.beforeAll(async ({ request }) => resetData(request));

/** $1,250.00 from whole cents given as digits, as the Money section writes money. */
function dollars(cents: string | number) {
  const whole = BigInt(cents);
  const rest = String(whole % 100n).padStart(2, "0");
  return `$${(whole / 100n).toLocaleString("en-US")}.${rest}`;
}

test("the Money section sits under the dashboard, and its figures are the invoices' and the bills'", async ({
  page,
  request,
}) => {
  const owed = await (await request.get(`${API}/api/invoices/money`)).json();
  const bills = await (await request.get(`${API}/api/bills/dashboard`)).json();
  await page.goto("/");
  const money = page.getByRole("region", { name: "Money" });
  await expect(money).toBeVisible();

  const owedToUs = page.getByRole("region", { name: "Owed to us" });
  await expect(owedToUs).toContainText(dollars(owed.owed.cents));
  await expect(owedToUs.getByRole("link", { name: /^Overdue/ })).toContainText(dollars(owed.overdue.cents));

  const weOwe = page.getByRole("region", { name: "What we owe" });
  await expect(weOwe).toContainText(dollars(bills.owed.total_cents));
  await expect(weOwe.getByRole("link", { name: /^Overdue/ })).toContainText(dollars(bills.overdue.total_cents));

  await expect(page.getByRole("region", { name: "Payments received" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Spending by category" })).toBeVisible();
});

test("the cash flow's Cash today is the books' Cash, and Overdue opens the overdue invoices", async ({
  page,
  request,
}) => {
  const flow = await (await request.get(`${API}/api/cash-flow`)).json();
  const { accounts } = await (await request.get(`${API}/api/books/balances`)).json();
  const cash = accounts.find((account: { key: string }) => account.key === "cash");
  // R157: they agree to the cent on a fresh copy.
  expect(flow.cash_today).toBe(cash.balance_cents);

  await page.goto("/");
  await page
    .getByRole("region", { name: "Owed to us" })
    .getByRole("link", { name: /^Overdue/ })
    .click();
  await expect(page).toHaveURL(/\/invoices\?status=overdue$/);
});
