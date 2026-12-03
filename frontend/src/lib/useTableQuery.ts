import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import type { TableQuery } from "../components/DataTable";

/**
 * A table's search, sort, page and filter live in the address, so a refresh keeps
 * them and a link (such as "View all in Deals") can open the table filtered.
 */
export function useTableQuery(defaultSort = "name", filterKey?: string) {
  const [params, setParams] = useSearchParams();
  const query: TableQuery = useMemo(
    () => ({
      q: params.get("q") ?? "",
      sort: params.get("sort") ?? defaultSort,
      order: params.get("order") === "desc" ? "desc" : "asc",
      page: Math.max(1, Number(params.get("page")) || 1),
    }),
    [params, defaultSort],
  );
  const filter = filterKey ? (params.get(filterKey) ?? "") : "";

  const update = useCallback(
    (next: Partial<TableQuery> & { filter?: string }) => {
      setParams(
        (old) => {
          const result = new URLSearchParams(old);
          const set = (key: string, value: string | undefined, fallback: string) => {
            if (value === undefined) return;
            if (value === "" || value === fallback) result.delete(key);
            else result.set(key, value);
          };
          set("q", next.q, "");
          set("sort", next.sort, defaultSort);
          set("order", next.order, "asc");
          set("page", next.page === undefined ? undefined : String(next.page), "1");
          if (filterKey) set(filterKey, next.filter, "");
          return result;
        },
        { replace: true },
      );
    },
    [setParams, defaultSort, filterKey],
  );
  return { query, filter, update };
}
