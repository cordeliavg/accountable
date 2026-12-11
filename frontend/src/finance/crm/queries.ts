/**
 * The CRM's records as the books screens in src/finance read them, under the course's names,
 * from this app's own API.
 *
 * The quotes' panels sit on this app's deal and organization pages, which hand them the record
 * as `{id, name, stage}`. The deal pickers read every open deal, for New quote, or every won deal,
 * for New invoice: this app's list sends them in pages of up to 100, so each reads the first and
 * then the rest at once.
 */
import { useQuery } from "@tanstack/react-query";

import type { DealRow, OrganizationRow as CrmOrganizationRow, Page } from "../../api/types";
import type { StageKey } from "../../lib/stages";
import { api } from "../lib/api";

export type Stage = StageKey;

/** A deal as the deal picker lists it: its organization's name as the hint under it. */
export type Deal = { id: number; name: string; stage: Stage; organization_name: string | null };

/** What a deal's Quotes panel needs of the deal. */
export type DealDetail = { id: number; name: string; stage: Stage };

/** What an organization's Quotes panel needs of the organization. */
export type OrganizationDetail = { id: number; name: string };

const PAGE_SIZE = 100;

function dealsPage(filter: string, page: number) {
  return api<Page<DealRow>>(`/deals?${filter}&sort=name&page=${page}&page_size=${PAGE_SIZE}`);
}

async function everyDeal(filter: string): Promise<Deal[]> {
  const first = await dealsPage(filter, 1);
  const pages = Math.ceil(first.total / PAGE_SIZE);
  const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, at) => dealsPage(filter, at + 2)));
  return [first, ...rest].flatMap((page) =>
    page.items.map((row) => ({
      id: row.id,
      name: row.name,
      stage: row.stage,
      organization_name: row.organization?.name ?? null,
    })),
  );
}

/** Every open deal, for the deal picker of New quote (R87). */
export function useDeals() {
  return useQuery({ queryKey: ["open deals"], queryFn: () => everyDeal("open=true") });
}

/** Every won deal, for the deal picker of New invoice (R104). */
export function useWonDeals() {
  return useQuery({ queryKey: ["won deals"], queryFn: () => everyDeal("stage=won") });
}

/** An organization as the supplier picker lists it (R138). */
export type OrganizationRow = { id: number; name: string };

function organizationsPage(page: number) {
  return api<Page<CrmOrganizationRow>>(`/organizations?sort=name&page=${page}&page_size=${PAGE_SIZE}`);
}

async function everyOrganization(): Promise<OrganizationRow[]> {
  const first = await organizationsPage(1);
  const pages = Math.ceil(first.total / PAGE_SIZE);
  const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, at) => organizationsPage(at + 2)));
  return [first, ...rest].flatMap((page) => page.items.map(({ id, name }) => ({ id, name })));
}

/** Every organization, for the bill form's supplier picker, read page after page as the deal pickers are. */
export function useOrganizations() {
  return useQuery({ queryKey: ["every organization"], queryFn: everyOrganization });
}
