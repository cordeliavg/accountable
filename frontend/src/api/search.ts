/** The top-bar search's data (R52). */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, queryString } from "./client";
import type { Ref, StageKey } from "./types";

export type SearchGroup<T> = { items: T[]; total: number };
export type SearchResults = {
  organizations: SearchGroup<{ id: number; name: string; industry: string | null }>;
  contacts: SearchGroup<{ id: number; name: string; organization: Ref | null }>;
  deals: SearchGroup<{ id: number; name: string; stage: StageKey; organization: Ref | null }>;
  /** Active products only (R72). */
  products: SearchGroup<{ id: number; name: string; unit_price_cents: number }>;
};

export const SEARCH_PAUSE_MS = 200;

/** The text, once it has stopped changing for `ms`. */
export function useSettled(text: string, ms = SEARCH_PAUSE_MS): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), ms);
    return () => clearTimeout(timer);
  }, [text, ms]);
  return settled;
}

/**
 * Searches after a 200 ms pause in typing. Each answer is kept under its own text, so an
 * answer to an earlier search that arrives late can never replace a later one's.
 */
export function useTopSearch(text: string) {
  const q = useSettled(text.trim());
  return useQuery({
    queryKey: ["search", q],
    queryFn: () => api<SearchResults>(`/api/search${queryString({ q })}`),
    enabled: q !== "",
    placeholderData: keepPreviousData,
  });
}
