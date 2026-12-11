import { readFileSync } from "node:fs";
import path from "node:path";

import type { Page, Response } from "@playwright/test";

import { ROOT } from "./books";
import { API, expect, resetData, signIn, SIGNED_OUT, test } from "./fixtures";
import { ANA, LUIS } from "./people";

// Company settings (B1 to B22, now R75-R85). Each test starts from the made-up company, and no
// other spec reads the settings. Copied from the course. Its changes, where this app differs on
// purpose: the page opens from "Company settings" in this app's user menu; the made-up company
// was saved by nobody, so it shows no "Last changed" line (R79), and a save shows who with no date
// (R78); the API is at /api/company (R51) and answers in this app's error shape; this app gives a
// page no title of its own; and with no invoices yet, the logo is checked on a quote's preview and
// a prefix against the sample quotes' numbers.

test.beforeEach(async ({ request }) => resetData(request));

const SAMPLE_COMPANY = {
  "Company name": "Plainsong Systems",
  Address: "48 Orchard Row, Suite 210\nBrooklyn, NY 11201",
  Email: "accounts@plainsong.example",
  Phone: "(718) 555-0142",
  "Tax label": "Sales tax",
  "Tax rate": "8.875",
  "Payment terms": "30",
  "Quote prefix": "QT-",
  "Invoice prefix": "INV-",
};
type Label = keyof typeof SAMPLE_COMPANY;

const CLASH = "Clashes with the quote prefix. Neither can start with the other, ignoring capitals";
const COMPANY = "/api/company";

function box(page: Page, label: Label) {
  return page.getByLabel(label, { exact: true });
}

function saveButton(page: Page) {
  return page.getByRole("button", { name: "Save settings" });
}

async function openSettings(page: Page) {
  await page.goto("/settings");
  await expect(box(page, "Company name")).toBeVisible();
}

async function expectValues(page: Page, values: Record<Label, string>) {
  for (const [label, value] of Object.entries(values)) {
    await expect(box(page, label as Label), label).toHaveValue(value);
  }
}

function isSettingsSave(response: Response) {
  return response.request().method() === "PATCH" && new URL(response.url()).pathname === COMPANY;
}

/** Counts the saves the page sends from now on. */
function countSaves(page: Page) {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PATCH" && new URL(request.url()).pathname === COMPANY) sent.push(request.url());
  });
  return sent;
}

/** Saves with the button and waits for the backend's reply, and the message saying so. */
async function save(page: Page) {
  const saved = page.waitForResponse(isSettingsSave);
  await saveButton(page).click();
  const reply = await saved;
  expect(reply.ok(), await reply.text()).toBe(true);
  await expect(page.getByText("Settings saved.")).toBeVisible();
  return reply;
}

test("the menu opens Company settings, with no section marked as current", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
  await page.getByRole("button", { name: `Account: ${ANA.name}` }).click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Company settings" }).click();

  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Company settings");
  await expectValues(page, SAMPLE_COMPANY);
  // The made-up company was saved by nobody (R79).
  await expect(page.getByText(/^Last changed by/)).toHaveCount(0);
  await expect(page.getByText("No company name yet.")).toHaveCount(0);
  const sections = page.getByRole("navigation", { name: "Sections" });
  await expect(sections.locator('[aria-current="page"]')).toHaveCount(0);
});

test("a save is seen by every teammate", async ({ page, browser, baseURL }) => {
  const changed: Record<Label, string> = {
    "Company name": "Harbour Light Consulting",
    Address: "12 Quay Street\nPortland, ME 04101",
    Email: "billing@harbourlight.example",
    Phone: "(207) 555-0117",
    "Tax label": "State sales tax",
    "Tax rate": "7.25",
    "Payment terms": "14",
    "Quote prefix": "EST-",
    "Invoice prefix": "BILL-",
  };
  await openSettings(page);
  for (const [label, value] of Object.entries(changed)) await box(page, label as Label).fill(value);

  await save(page);

  await expect(page.getByText(`Last changed by ${ANA.name}`)).toBeVisible();
  await page.reload();
  await expectValues(page, changed);

  // Luis, signed in on another browser.
  const elsewhere = await browser.newContext({ baseURL, storageState: SIGNED_OUT });
  try {
    const luisPage = await elsewhere.newPage();
    await luisPage.goto("/settings");
    await signIn(luisPage, LUIS);
    await expect(box(luisPage, "Company name")).toBeVisible();
    await expectValues(luisPage, changed);
    await expect(luisPage.getByText(`Last changed by ${ANA.name}`)).toBeVisible();
  } finally {
    await elsewhere.close();
  }
});

test("out-of-range values are refused on the page, without sending anything", async ({ page }) => {
  await openSettings(page);
  const saves = countSaves(page);

  await box(page, "Company name").fill("");
  await box(page, "Tax rate").fill("150");
  await box(page, "Payment terms").fill("400");
  await box(page, "Invoice prefix").fill("inv-");
  await box(page, "Quote prefix").fill("INV-");
  await saveButton(page).click();

  await expect(box(page, "Company name")).toHaveAccessibleDescription("Enter the company name");
  await expect(box(page, "Tax rate")).toHaveAccessibleDescription("Enter a rate from 0 to 100%");
  await expect(box(page, "Payment terms")).toHaveAccessibleDescription("Enter a whole number of days from 0 to 365");
  await expect(box(page, "Invoice prefix")).toHaveAccessibleDescription(CLASH);
  await expect(box(page, "Quote prefix")).toHaveAccessibleDescription("Up to 10 letters, digits and hyphens.");
  await expect(page.getByText(CLASH)).toBeVisible();
  expect(saves).toEqual([]);

  await page.reload();
  await expectValues(page, SAMPLE_COMPANY);
});

test("the API refuses them too", async ({ request }) => {
  const before = await (await request.get(`${API}${COMPANY}`)).json();
  // The sample quotes start at QT-0001, so a new invoice prefix of QT-0 is the start of their numbers (B6).
  const startOfAQuote = "Clashes with quote QT-0001, which starts with it, ignoring capitals";
  const startOfAnInvoice = "Clashes with invoice INV-0001, which starts with it, ignoring capitals";
  const refused: [object, Record<string, string>][] = [
    [{ tax_rate: 150 }, { tax_rate: "Enter a rate from 0 to 100%" }],
    [{ tax_rate: "8.8751" }, { tax_rate: "Use at most three decimal places" }],
    [{ payment_terms_days: 400 }, { payment_terms_days: "Enter a whole number of days from 0 to 365" }],
    // The sample invoices start at INV-0001, so a new quote prefix of INV- is the start of theirs too (B6).
    [
      { quote_prefix: "INV-", invoice_prefix: "inv-" },
      { invoice_prefix: CLASH, quote_prefix: startOfAnInvoice },
    ],
    [{ quote_prefix: "inv-" }, { invoice_prefix: CLASH, quote_prefix: startOfAnInvoice }],
    [{ quote_prefix: "EST-", invoice_prefix: "QT-0" }, { invoice_prefix: startOfAQuote }],
    [{ company_name: " " }, { company_name: "Enter the company name" }],
  ];
  for (const [body, fields] of refused) {
    const reply = await request.patch(`${API}${COMPANY}`, { data: body });
    expect(reply.status(), JSON.stringify(body)).toBe(422);
    expect((await reply.json()).error.fields, JSON.stringify(body)).toEqual(fields);
  }
  expect(await (await request.get(`${API}${COMPANY}`)).json()).toEqual(before);
});

test("at 1280 by 720 the company and tax panels and the button fit, Enter in the address adds a line, and Enter in a box saves", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openSettings(page);
  await expect(saveButton(page)).toBeInViewport({ ratio: 1 });
  for (const panel of ["Company", "Tax", "Quotes and invoices"]) {
    await expect(page.getByRole("region", { name: panel, exact: true }), panel).toBeInViewport({ ratio: 1 });
  }
  // The page scrolls to the Documents panel below them.
  await expect(page.getByRole("region", { name: "Documents" })).not.toBeInViewport({ ratio: 1 });

  const saves = countSaves(page);
  await box(page, "Address").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("USA");
  await expect(box(page, "Address")).toHaveValue(`${SAMPLE_COMPANY.Address}\nUSA`);
  expect(saves).toEqual([]);

  const saved = page.waitForResponse(isSettingsSave);
  await box(page, "Phone").press("Enter");
  const reply = await saved;
  expect((await reply.json()).address).toBe(`${SAMPLE_COMPANY.Address}\nUSA`);
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await expect(saveButton(page)).toBeInViewport({ ratio: 1 });
});

const LOGO = path.join(ROOT, "e2e", "files", "logo.png");
const NOT_A_PICTURE = path.join(ROOT, "e2e", "files", "not-a-picture.png");

function sample(page: Page) {
  return page.getByTestId("sample-invoice");
}

test("choosing a design and an accent color changes the sample before saving, and a color too light is refused", async ({
  page,
}) => {
  await openSettings(page);
  const saves = countSaves(page);
  const title = sample(page).locator("svg text", { hasText: /^Invoice$/ });
  // Banner, the sample company's, sets Invoice in white on a band of the accent color.
  await expect(title).toHaveAttribute("fill", "#FFFFFF");

  // The radio itself is for screen readers, and the card is what a person clicks.
  await page.getByRole("group", { name: "Design" }).getByText("Ledger", { exact: true }).click();
  await expect(page.getByRole("radio", { name: "Ledger" })).toBeChecked();
  await page.getByLabel("Accent color", { exact: true }).fill("#107fa4");
  await expect(title).toHaveAttribute("fill", "#107FA4");
  expect(saves).toEqual([]);

  await page.getByLabel("Accent color", { exact: true }).fill("#FFC145");
  await saveButton(page).click();
  await expect(page.getByText("Too light to read on white. Choose a darker color")).toBeVisible();
  expect(saves).toEqual([]);
});

test("a logo is chosen and saved, and shows in the panel and on a quote's preview", async ({ page, request }) => {
  await openSettings(page);
  await page.getByLabel("Logo file").setInputFiles(LOGO);
  const chosen = readFileSync(LOGO).toString("base64");
  await expect(page.getByAltText("Logo")).toHaveAttribute("src", `data:image/png;base64,${chosen}`);
  const saved = page.waitForResponse(isSettingsSave);
  await saveButton(page).click();
  expect((await saved).ok()).toBe(true);

  await page.reload();
  await expect(page.getByAltText("Logo")).toHaveAttribute("src", `data:image/png;base64,${chosen}`);
  const [quote]: { id: number }[] = await (await request.get(`${API}/api/quotes`)).json();
  await page.goto(`/quotes/${quote.id}`);
  await expect(page.locator("svg image").first()).toHaveAttribute("href", `data:image/png;base64,${chosen}`);
});

test.describe("a file that isn't a picture", () => {
  test.use({ allowedConsoleErrors: [/status of 422/] });

  test("is refused by the backend, though it's named .png, and nothing changes", async ({ page }) => {
    await openSettings(page);
    const before = await page.getByAltText("Logo").getAttribute("src");
    await page.getByLabel("Logo file").setInputFiles(NOT_A_PICTURE);
    // The page reads the file before it puts it in the form, so a save sent sooner would carry no logo.
    const chosen = readFileSync(NOT_A_PICTURE).toString("base64");
    await expect(page.getByAltText("Logo")).toHaveAttribute("src", `data:image/png;base64,${chosen}`);
    const refused = page.waitForResponse(isSettingsSave);
    await saveButton(page).click();
    expect((await refused).status()).toBe(422);
    await expect(page.getByText("Choose a PNG or JPEG image")).toBeVisible();

    await page.reload();
    await expect(page.getByAltText("Logo")).toHaveAttribute("src", before!);
  });
});
