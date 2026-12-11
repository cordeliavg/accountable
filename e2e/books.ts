/**
 * The course's end-to-end helpers for the books areas, written on this app's API: its paths start
 * with /api, a list comes in pages, a deal's value is in cents, and its errors are
 * {"error": {"code", "message", "fields"}}. `request` is the fixtures' own, signed in as Ana.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { APIRequestContext, Page } from "@playwright/test";

import { API, expect } from "./fixtures";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

type Added = { id: number; name: string };

async function post<T>(request: APIRequestContext, route: string, data: object): Promise<T> {
  const reply = await request.post(`${API}/api${route}`, { data });
  expect(reply.ok(), `POST ${route}: ${await reply.text()}`).toBe(true);
  return reply.json();
}

/** An organization, a contact and a deal, for tests that need one of each, as the course's helper made. */
export async function addLinkedDeal(
  request: APIRequestContext,
  name: string,
  deal: { stage?: string; close_date?: string } = {},
) {
  const organization = await post<Added>(request, "/organizations", { name: `${name} Ltd` });
  const contact = await post<Added>(request, "/contacts", {
    name: `${name} Contact`,
    organization_id: organization.id,
  });
  const added = await post<Added>(request, "/deals", {
    name,
    organization_id: organization.id,
    main_contact_id: contact.id,
    value_cents: 1_000_000,
    stage: "new",
    ...deal,
  });
  return { organization, contact, deal: added };
}

/** A deal by its name, such as one from the sample data. */
export async function findDeal(request: APIRequestContext, name: string) {
  const reply = await request.get(`${API}/api/deals`, { params: { q: name, page_size: 100 } });
  const { items }: { items: (Added & { stage: string })[] } = await reply.json();
  const found = items.find((deal) => deal.name === name);
  if (!found) throw new Error(`No deal is called ${name}`);
  return found;
}

/** A product from the price list by its name, such as one from the sample data. */
export async function findProduct(request: APIRequestContext, name: string) {
  const reply = await request.get(`${API}/api/products`);
  const products: (Added & { unit_price_cents: number })[] = await reply.json();
  const found = products.find((product) => product.name === name);
  if (!found) throw new Error(`No product is called ${name}`);
  return found;
}

export type QuoteLineFields = { product_id: number; quantity: number; unit_price_cents: number };

/** A new draft on the deal, with these lines, for tests that need a quote in a given state. */
export function addQuote(request: APIRequestContext, deal_id: number, lines: QuoteLineFields[]) {
  return post<{ id: number; number: string }>(request, "/quotes", { deal_id, lines });
}

export function sendQuote(request: APIRequestContext, id: number) {
  return post<{ id: number; number: string }>(request, `/quotes/${id}/send`, {});
}

/** A downloaded PDF's text, page by page with a form feed between, read back with pypdf. */
export function pdfText(file: string) {
  return execFileSync("uv", ["run", "--no-sync", "python", "backend/tests/pdf_text.py", file], {
    cwd: ROOT,
    encoding: "utf8",
  });
}

/** A day as yyyy-MM-dd, so many days from today in this computer's zone. */
export function isoDay(offsetDays = 0) {
  const day = new Date();
  day.setDate(day.getDate() + offsetDays);
  const month = String(day.getMonth() + 1).padStart(2, "0");
  const date = String(day.getDate()).padStart(2, "0");
  return `${day.getFullYear()}-${month}-${date}`;
}

/** A product at $100.00 unless the values say otherwise. */
export function addProduct(request: APIRequestContext, name: string, values: object = {}) {
  return post<Added>(request, "/products", { name, unit_price_cents: 10000, ...values });
}

type DraftLine = { product_id: number; quantity?: number; unit_price_cents?: number; description?: string | null };
export type Invoice = { id: number; number: string | null; total_cents: number; owed_cents: number };

/** A draft on a won deal, with its Bill to filled in from the deal (R104). */
export function startInvoice(request: APIRequestContext, dealId: number) {
  return post<Invoice>(request, "/invoices", { deal_id: dealId });
}

export async function saveDraft(request: APIRequestContext, invoiceId: number, body: { lines: DraftLine[] }) {
  const reply = await request.patch(`${API}/api/invoices/${invoiceId}`, { data: body });
  expect(reply.ok(), `PATCH /invoices/${invoiceId}: ${await reply.text()}`).toBe(true);
  return (await reply.json()) as Invoice;
}

/** Issues a draft, saving these lines first if any are given. It's issued today, so it's never overdue. */
export function issueInvoice(request: APIRequestContext, invoiceId: number, body: { lines?: DraftLine[] } = {}) {
  return post<Invoice>(request, `/invoices/${invoiceId}/issue`, body);
}

/** A won deal with an issued invoice of one line, for tests that need one. */
export async function addIssuedInvoice(request: APIRequestContext, name: string, unitPriceCents = 100000) {
  const linked = await addLinkedDeal(request, name, { stage: "won", close_date: isoDay() });
  const product = await addProduct(request, `${name} product`, { unit_price_cents: unitPriceCents });
  const draft = await startInvoice(request, linked.deal.id);
  const invoice = await issueInvoice(request, draft.id, { lines: [{ product_id: product.id }] });
  return { ...linked, product, invoice };
}

/** The opening balance, in whole cents, as of a yyyy-MM-dd day, or null for both to remove it (R119). */
export async function setOpeningBalance(request: APIRequestContext, cents: number | null, on: string | null) {
  const reply = await request.patch(`${API}/api/company`, {
    data: { opening_balance_cents: cents, opening_balance_on: on },
  });
  expect(reply.ok(), `PATCH /company: ${await reply.text()}`).toBe(true);
}

/** An organization with no contacts or deals, such as a supplier. */
export function addOrganization(request: APIRequestContext, name: string) {
  return post<Added>(request, "/organizations", { name });
}

type BillFields = {
  organization_id: number;
  bill_number?: string;
  bill_date?: string;
  due_date?: string;
  amount_cents?: number;
  tax_cents?: number;
  category?: string;
  notes?: string;
  paid_on?: string;
};

/** A software bill for $100.00, dated today and so due in 30 days, unless the values say otherwise. */
export function addBill(request: APIRequestContext, values: BillFields) {
  return post<{ id: number; bill_number: string; total_cents: number }>(request, "/bills", {
    bill_number: "INV-0001",
    bill_date: isoDay(),
    amount_cents: 10000,
    category: "software",
    ...values,
  });
}

/** Picks a record in one of the books screens' searchable pickers, such as a bill's supplier. */
export async function chooseInPicker(page: Page, label: string, name: string) {
  // Exact, or "Organization" would also find the top bar's search box.
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page
    .getByRole("dialog")
    .last()
    .getByPlaceholder(/^Search /)
    .fill(name);
  await page.getByRole("option", { name }).first().click();
}
