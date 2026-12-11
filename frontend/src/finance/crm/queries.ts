/**
 * The CRM's records as the books screens in src/finance read them, under the course's names,
 * from this app's own API.
 *
 * The quotes' panels sit on this app's deal and organization pages, which hand them the record
 * as `{id, name, stage}`. The deal picker reads every open deal: this app's list sends them in
 * pages of up to 100, so it reads the first and then the rest at once.
 */
import { useQuery } from "@tanstack/react-query";

import type { DealRow, Page } from "../../api/types";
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

function openDealsPage(page: number) {
  return api<Page<DealRow>>(`/deals?open=true&sort=name&page=${page}&page_size=${PAGE_SIZE}`);
}

async function everyOpenDeal(): Promise<Deal[]> {
  const first = await openDealsPage(1);
  const pages = Math.ceil(first.total / PAGE_SIZE);
  const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, at) => openDealsPage(at + 2)));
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
  return useQuery({ queryKey: ["open deals"], queryFn: everyOpenDeal });
}
