import { expect, type Locator, type Page } from "@playwright/test";

export function table(page: Page, label: string): Locator {
  return page.getByRole("region", { name: label }).getByRole("table");
}

/** The first column of every row, as shown. */
export async function firstColumn(page: Page, label: string): Promise<string[]> {
  return table(page, label).locator("tbody tr td:first-child").allInnerTexts();
}

/** Types a search and waits for the server's answer to it. */
export async function search(page: Page, label: string, text: string) {
  const kind = label.toLowerCase();
  const answered = page.waitForResponse((r) => {
    const url = new URL(r.url());
    return url.pathname === `/api/${kind}` && (url.searchParams.get("q") ?? "") === text;
  });
  await page.getByRole("searchbox", { name: `Search ${kind}` }).fill(text);
  await answered;
}

/** Waits until the first column shows exactly these values. */
export async function expectFirstColumn(
  page: Page,
  label: string,
  expected: string[],
  options: { sorted?: boolean } = {},
) {
  await expect
    .poll(async () => {
      const values = await firstColumn(page, label);
      return options.sorted ? [...values].sort() : values;
    })
    .toEqual(options.sorted ? [...expected].sort() : expected);
}

export async function sortBy(page: Page, label: string, column: string) {
  await table(page, label).getByRole("columnheader", { name: column }).getByRole("button").click();
}

export function dialog(page: Page, name?: string | RegExp): Locator {
  return name ? page.getByRole("dialog", { name }) : page.getByRole("dialog");
}

/** Waits for a success toast and returns its text. */
export async function toast(page: Page, text: string | RegExp) {
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible();
}
