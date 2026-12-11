/**
 * The course's end-to-end helpers for the books areas, written on this app's API: its paths start
 * with /api, a list comes in pages, a deal's value is in cents, and its errors are
 * {"error": {"code", "message", "fields"}}. `request` is the fixtures' own, signed in as Ana.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { APIRequestContext } from "@playwright/test";

import { API, expect } from "./fixtures";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

type Added = { id: number; name: string };

async function post<T>(request: APIRequestContext, route: string, data: object): Promise<T> {
  const reply = await request.post(`${API}/api${route}`, { data });
  expect(reply.ok(), `POST ${route}: ${await reply.text()}`).toBe(true);
  return reply.json();
}

/** An organization, a contact and a deal, for tests that need one of each, as the course's helper made. */
export async function addLinkedDeal(request: APIRequestContext, name: string, deal: { stage?: string } = {}) {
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
