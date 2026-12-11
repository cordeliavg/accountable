import type { Page } from "@playwright/test";

import { addBill, addOrganization, chooseInPicker, isoDay } from "./books";
import { API, expect, resetData, test } from "./fixtures";

// Bills from suppliers (E1 to E19, E25, E26, now R133-R141), copied from the course. Its changes,
// where this app differs on purpose: the course started each test on an empty database, and this
// app's tests start from the sample data, so each test adds a supplier of its own, named so no
// sample record matches, and reads the table through its search; the dashboard's Money section
// comes with `reports`; the delete dialog, the API's errors and who changed a bill are this app's.

test.beforeEach(async ({ request }) => resetData(request));

const TAKEN = "This supplier already has a bill with this number";

function heading(page: Page, name: string) {
  return page.getByRole("heading", { level: 1, name });
}

function dialog(page: Page) {
  return page.getByRole("dialog");
}

function row(page: Page, supplier: string) {
  return page.getByRole("row", { name: new RegExp(`^${supplier}`) });
}

function suppliers(page: Page) {
  return page.locator("tbody tr td:first-child");
}

function details(page: Page) {
  return page.getByRole("region", { name: "Details" });
}

/** The page title with its chip and its Edit, Mark paid or Mark unpaid, and Delete buttons. */
function pageHeader(page: Page) {
  return page.getByRole("main").getByRole("heading", { level: 1 }).locator("xpath=..");
}

/** A plain date as the app shows it, such as Nov 3, 2026. */
function shown(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function isoOf(day: Date) {
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

test("a bill can be added, edited, marked paid and unpaid, and deleted", async ({ page, request }) => {
  await addOrganization(request, "Zephyr Software");
  await page.goto("/bills?status=all&q=zephyr");
  await expect(page.getByText("No bills match.")).toBeVisible();

  await page.getByRole("button", { name: "Add bill" }).first().click();
  await chooseInPicker(page, "Supplier", "Zephyr Software");
  await dialog(page).getByLabel("Bill number").fill("INV-0042");
  await dialog(page).getByLabel("Category").selectOption("Software");
  await dialog(page).getByLabel("Bill date").fill(isoDay(-10));
  await expect(dialog(page).getByLabel("Due date")).toHaveValue(isoDay(20));
  await dialog(page).getByLabel("Amount").fill("1,240");
  await dialog(page).getByLabel("Tax").fill("110.05");
  await expect(dialog(page).getByTestId("bill-total")).toHaveText("Total$1,350.05");
  await dialog(page).getByRole("button", { name: "Save bill" }).click();
  await expect(page.getByText("Bill saved.")).toBeVisible();
  await expect(row(page, "Zephyr Software")).toContainText("$1,350.05");
  await expect(row(page, "Zephyr Software")).toContainText(shown(isoDay(20)));

  await row(page, "Zephyr Software").getByRole("link", { name: "Zephyr Software" }).click();
  await expect(heading(page, "Bill INV-0042")).toBeVisible();
  await expect(details(page)).toContainText("$1,350.05");
  await expect(details(page)).toContainText("Not paid yet");

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(dialog(page).getByLabel("Due date")).toHaveValue(isoDay(20));
  await dialog(page).getByLabel("Due date").fill(isoDay(25));
  await dialog(page).getByRole("button", { name: "Save bill" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(details(page)).toContainText(shown(isoDay(25)));

  await page.goto("/bills?q=zephyr");
  await page.getByRole("button", { name: "Mark paid bill INV-0042 from Zephyr Software" }).click();
  await expect(dialog(page).getByLabel("Paid on")).toHaveValue(isoDay());
  await dialog(page).getByLabel("Paid on").fill(isoDay(-3));
  await dialog(page).getByRole("button", { name: "Mark paid" }).click();
  await expect(page.getByText("Bill marked paid.")).toBeVisible();
  await expect(page.getByText('No unpaid bills match "zephyr".')).toBeVisible();

  await page.goto("/bills?status=paid&q=zephyr");
  await expect(suppliers(page)).toHaveText(["Zephyr Software"]);
  await row(page, "Zephyr Software")
    .getByRole("button", { name: /^Mark unpaid/ })
    .click();
  await expect(page.getByText("Bill marked unpaid.")).toBeVisible();
  await expect(page.getByText('No paid bills match "zephyr".')).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(suppliers(page)).toHaveText(["Zephyr Software"]);

  await row(page, "Zephyr Software").getByRole("link", { name: "Zephyr Software" }).click();
  await expect(details(page)).toContainText(shown(isoDay(-3)));
  await pageHeader(page).getByRole("button", { name: "Mark unpaid" }).click();
  await expect(details(page)).toContainText("Not paid yet");
  await expect(pageHeader(page).getByRole("button", { name: "Mark paid" })).toBeVisible();

  await pageHeader(page).getByRole("button", { name: "Delete" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Delete bill INV-0042 from Zephyr Software?");
  await expect(confirm).toContainText("This can't be undone.");
  await confirm.getByRole("button", { name: "Delete bill" }).click();
  await expect(page.getByText("Bill deleted.")).toBeVisible();
  await expect(heading(page, "Bills")).toBeVisible();
});

test.describe("a number used twice", () => {
  // The page's second try is refused with a 422, which the browser logs.
  test.use({ allowedConsoleErrors: [/status of 422/] });

  test("a number can't be used twice for one supplier, through the page or the API", async ({ page, request }) => {
    const zephyr = await addOrganization(request, "Zephyr Software");
    const quill = await addOrganization(request, "Quill Properties");
    await addBill(request, { organization_id: zephyr.id, bill_number: "INV-0042" });
    await page.goto("/bills?q=zephyr");
    await expect(suppliers(page)).toHaveText(["Zephyr Software"]);

    await page.getByRole("button", { name: "Add bill" }).click();
    await chooseInPicker(page, "Supplier", "Zephyr Software");
    await dialog(page).getByLabel("Bill number").fill("inv-0042");
    await dialog(page).getByLabel("Category").selectOption("Office");
    await dialog(page).getByLabel("Amount").fill("10");
    await dialog(page).getByRole("button", { name: "Save bill" }).click();
    await expect(dialog(page).getByText(TAKEN)).toBeVisible();
    await expect(dialog(page).getByLabel("Bill number")).toHaveAttribute("aria-invalid", "true");

    const reply = await request.post(`${API}/api/bills`, {
      data: {
        organization_id: zephyr.id,
        bill_number: "Inv-0042",
        bill_date: isoDay(),
        amount_cents: 1,
        category: "office",
      },
    });
    expect(reply.status()).toBe(422);
    expect((await reply.json()).error.fields).toEqual({ bill_number: TAKEN });

    await chooseInPicker(page, "Supplier", "Quill Properties");
    await dialog(page).getByRole("button", { name: "Save bill" }).click();
    await expect(dialog(page)).toHaveCount(0);
    const quills = await (await request.get(`${API}/api/bills?organization_id=${quill.id}`)).json();
    expect(quills.map((bill: { bill_number: string }) => bill.bill_number)).toEqual(["inv-0042"]);
  });
});

test("an unpaid bill past its due date shows as overdue in the list and on its page", async ({ page, request }) => {
  const supplier = await addOrganization(request, "Quill Properties");
  const late = await addBill(request, {
    organization_id: supplier.id,
    bill_number: "KP-2610",
    bill_date: isoDay(-31),
    due_date: isoDay(-1),
    amount_cents: 450000,
    category: "office",
  });
  await addBill(request, { organization_id: supplier.id, bill_number: "KP-2611", due_date: isoDay(), amount_cents: 1 });

  await page.goto("/bills?q=quill");
  await expect(row(page, "Quill Properties").first().getByText("Overdue")).toBeVisible();
  await page.goto("/bills?status=overdue&q=quill");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody tr")).toContainText("KP-2610");

  await page.goto(`/bills/${late.id}`);
  await expect(pageHeader(page).getByText("Overdue")).toBeVisible();
});

test("an organization's page lists its bills and can't delete it while it has them", async ({ page, request }) => {
  const supplier = await addOrganization(request, "Zephyr Software");
  const now = new Date();
  const lastMonth = isoOf(new Date(now.getFullYear(), now.getMonth() - 1, 15));
  const nextMonth = isoOf(new Date(now.getFullYear(), now.getMonth() + 1, 1));
  await addBill(request, {
    organization_id: supplier.id,
    bill_number: "NS-1",
    bill_date: isoOf(new Date(now.getFullYear(), now.getMonth() - 1, 15 - 30)),
    due_date: lastMonth,
    amount_cents: 110000,
  });
  await addBill(request, {
    organization_id: supplier.id,
    bill_number: "NS-2",
    due_date: nextMonth,
    amount_cents: 310000,
  });
  await addBill(request, {
    organization_id: supplier.id,
    bill_number: "NS-0",
    bill_date: isoDay(-60),
    due_date: isoDay(-59),
    amount_cents: 99,
    paid_on: isoDay(-50),
  });

  await page.goto(`/organizations/${supplier.id}`);
  const panel = page.getByRole("region", { name: "Bills" });
  await expect(panel.getByRole("link")).toHaveText(["NS-1", "NS-2", "NS-0"]);
  await expect(panel).toContainText("$4,200.00 unpaid, $1,100.00 of it overdue");

  await panel.getByRole("button", { name: "Add bill" }).click();
  await expect(dialog(page).getByRole("combobox", { name: "Supplier" })).toHaveText("Zephyr Software");
  await dialog(page).getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("main").getByRole("button", { name: "Delete", exact: true }).click();
  const refusal = page.getByRole("dialog", { name: "Zephyr Software can't be deleted" });
  await expect(refusal).toContainText("Zephyr Software has 3 bills, so it can't be deleted.");
  await refusal.getByRole("button", { name: "Close" }).click();
  expect((await request.get(`${API}/api/organizations/${supplier.id}`)).status()).toBe(200);
});

test("the table keeps its search, sort, filter and page, and says what its filter leaves out", async ({
  page,
  request,
}) => {
  const supplier = await addOrganization(request, "Zephyr Hosting");
  for (let number = 1; number <= 54; number += 1) {
    await addBill(request, {
      organization_id: supplier.id,
      bill_number: `ZH-${String(number).padStart(2, "0")}`,
      amount_cents: number * 100,
      paid_on: number % 9 === 0 ? isoDay() : undefined,
    });
  }
  await page.goto("/bills?q=zh-");
  await page.getByRole("button", { name: /^All/ }).click();
  await page.getByRole("button", { name: "Total" }).click();
  await page.getByRole("button", { name: "Total" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("51-54 of 54")).toBeVisible();
  const numbers = page.locator("tbody tr td:nth-child(2)");
  await expect(numbers).toHaveText(["ZH-04", "ZH-03", "ZH-02", "ZH-01"]);
  const view = page.url();

  await page.locator("tbody tr").first().getByRole("link").click();
  await expect(heading(page, "Bill ZH-04")).toBeVisible();
  await page.goBack();

  await expect(page).toHaveURL(view);
  await expect(numbers).toHaveText(["ZH-04", "ZH-03", "ZH-02", "ZH-01"]);
  await expect(page.getByRole("searchbox", { name: "Search bills" })).toHaveValue("zh-");
  await expect(page.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("columnheader", { name: "Total" })).toHaveAttribute("aria-sort", "descending");

  await page.goto("/bills?q=ZH-27");
  await expect(page.getByText('No unpaid bills match "ZH-27". 1 bill matches under All.')).toBeVisible();
  await page.getByRole("button", { name: "Show all bills" }).click();
  await expect(numbers).toHaveText(["ZH-27"]);
});

test("a bill's Accounting panel shows each entry and reversal as it is added, paid and changed, and an account opens its ledger", async ({
  page,
  request,
}) => {
  const supplier = await addOrganization(request, "Zephyr Software");
  const bill = await addBill(request, { organization_id: supplier.id, bill_number: "NS-77" });
  await page.goto(`/bills/${bill.id}`);
  const panel = page.getByRole("region", { name: "Accounting" });
  await expect(panel.getByRole("article")).toHaveCount(1);
  await expect(panel).toContainText("Bill NS-77 from Zephyr Software");

  expect((await request.patch(`${API}/api/bills/${bill.id}`, { data: { paid_on: isoDay() } })).ok()).toBe(true);
  await page.reload();
  await expect(panel.getByRole("article")).toHaveCount(2);
  await expect(panel).toContainText("Bill NS-77 paid");

  expect((await request.patch(`${API}/api/bills/${bill.id}`, { data: { amount_cents: 25000 } })).ok()).toBe(true);
  await page.reload();
  // Added, paid, then the entry and the paid entry reversed and posted again.
  await expect(panel.getByRole("article")).toHaveCount(6);
  await expect(panel.getByText("Reversal")).toHaveCount(2);
  await expect(panel.getByText("Reversed", { exact: true })).toHaveCount(2);

  await panel.getByRole("link", { name: "Payable" }).first().click();
  await expect(page).toHaveURL(/\/accounting\/accounts\/payable$/);
  await expect(page.getByRole("heading", { level: 1, name: "Payable" })).toBeVisible();
});
