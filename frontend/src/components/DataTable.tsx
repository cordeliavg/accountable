/**
 * One table for Organizations, Contacts and Deals, built on TanStack Table (R7, R8, R11).
 *
 * Searching, sorting and paging happen on the server: the table holds the controlled
 * sorting and paging state, and the page passes the query to the API.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  createColumnHelper,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type PaginationState,
  type RowData,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import { Icon } from "./Icon";
import { formatNumber } from "../lib/format";

export const features = tableFeatures({ rowSortingFeature, rowPaginationFeature });
export type Features = typeof features;
export const columnHelper = <T extends RowData>() => createColumnHelper<Features, T>();
export type Columns<T extends RowData> = Array<ColumnDef<Features, T, unknown>>;

export const PAGE_SIZE = 25;
const EMPTY: never[] = [];
export const SEARCH_DELAY_MS = 200;

export interface TableQuery {
  q: string;
  sort: string;
  order: "asc" | "desc";
  page: number;
}

function resolve<T>(updater: Updater<T>, old: T): T {
  return typeof updater === "function" ? (updater as (old: T) => T)(old) : updater;
}

type SortDirection = false | "asc" | "desc";

function ariaSort(sorted: SortDirection, canSort: boolean): "ascending" | "descending" | "none" | undefined {
  if (sorted) return sorted === "asc" ? "ascending" : "descending";
  return canSort ? "none" : undefined;
}

const SORT_MARK: Record<string, string> = { asc: "▲", desc: "▼" };

function cellClass(columnId: string, numeric: string[]): string | undefined {
  if (numeric.includes(columnId)) return "num";
  return columnId === "actions" ? "actionscol" : undefined;
}

/** What an empty table shows: no results for the search or filter, or nothing yet. */
function EmptyState({
  search,
  filtered,
  empty,
  onClearSearch,
  onClearFilters,
}: {
  search: string;
  filtered: boolean;
  empty: { title: string; text: string; action: ReactNode };
  onClearSearch: () => void;
  onClearFilters?: () => void;
}) {
  if (search === "" && !filtered) {
    return (
      <div className="empty">
        <h2>{empty.title}</h2>
        <p>{empty.text}</p>
        {empty.action}
      </div>
    );
  }
  return (
    <div className="empty">
      <h2>No results</h2>
      <p>{search !== "" ? `Nothing matches “${search}”.` : "Nothing matches this filter."}</p>
      {search !== "" ? (
        <button className="btn secondary" onClick={onClearSearch}>
          Clear search
        </button>
      ) : (
        <button className="btn secondary" onClick={onClearFilters}>
          Show all
        </button>
      )}
    </div>
  );
}

export function DataTable<T extends { id: number }>({
  label,
  columns,
  rows,
  total,
  isLoading,
  isError,
  query,
  onQueryChange,
  numeric = [],
  searchPlaceholder,
  filters,
  filtered = false,
  onClearFilters,
  empty,
}: {
  label: string;
  columns: Columns<T>;
  rows: T[] | undefined;
  total: number;
  isLoading: boolean;
  isError?: boolean;
  query: TableQuery;
  onQueryChange: (next: Partial<TableQuery>) => void;
  numeric?: string[];
  searchPlaceholder: string;
  filters?: ReactNode;
  filtered?: boolean;
  onClearFilters?: () => void;
  empty: { title: string; text: string; action: ReactNode };
}) {
  // The search box waits until typing stops before asking the server.
  const [text, setText] = useState(query.q);
  const lastSent = useRef(query.q);
  useEffect(() => {
    if (query.q !== lastSent.current) {
      lastSent.current = query.q;
      setText(query.q);
    }
  }, [query.q]);
  useEffect(() => {
    if (text === lastSent.current) return;
    const timer = setTimeout(() => {
      lastSent.current = text;
      onQueryChange({ q: text, page: 1 });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, onQueryChange]);

  const sorting = useMemo<SortingState>(
    () => [{ id: query.sort, desc: query.order === "desc" }],
    [query.sort, query.order],
  );
  const pagination = useMemo<PaginationState>(() => ({ pageIndex: query.page - 1, pageSize: PAGE_SIZE }), [query.page]);
  const data = rows ?? EMPTY;

  const table = useTable({
    features,
    columns,
    data,
    getRowId: (row: T) => String(row.id),
    state: { sorting, pagination },
    onSortingChange: (updater: Updater<SortingState>) => {
      const [next] = resolve(updater, sorting);
      if (next) onQueryChange({ sort: next.id, order: next.desc ? "desc" : "asc", page: 1 });
    },
    onPaginationChange: (updater: Updater<PaginationState>) => {
      onQueryChange({ page: resolve(updater, pagination).pageIndex + 1 });
    },
    manualSorting: true,
    manualPagination: true,
    rowCount: total,
    enableSortingRemoval: false,
    enableMultiSort: false,
    sortDescFirst: false,
  });

  // A delete can empty the last page: go back to the page that is now last.
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pastTheEnd = !isLoading && !isError && total > 0 && query.page > lastPage;
  useEffect(() => {
    if (pastTheEnd) onQueryChange({ page: lastPage });
  }, [pastTheEnd, lastPage, onQueryChange]);

  const search = query.q.trim();
  const clearSearch = () => {
    setText("");
    lastSent.current = "";
    onQueryChange({ q: "", page: 1 });
  };
  const first = total === 0 ? 0 : (query.page - 1) * PAGE_SIZE + 1;
  const last = Math.min(query.page * PAGE_SIZE, total);
  const showEmpty = !isLoading && !isError && total === 0;

  return (
    <>
      <div className="toolbar">
        <div className="searchbox">
          <Icon name="search" />
          <input
            type="search"
            aria-label={`Search ${label.toLowerCase()}`}
            placeholder={searchPlaceholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        {filters}
      </div>
      <section className="panel tablepanel" aria-label={label}>
        {isError ? (
          <p className="loading" role="alert">
            Couldn't load {label.toLowerCase()}. Check that the server is running, then refresh.
          </p>
        ) : showEmpty ? (
          <EmptyState
            search={search}
            filtered={filtered}
            empty={empty}
            onClearSearch={clearSearch}
            onClearFilters={onClearFilters}
          />
        ) : (
          <>
            <table className="data">
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id}>
                    {group.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const sorted = header.column.getIsSorted();
                      const isNumeric = numeric.includes(header.column.id);
                      return (
                        <th
                          key={header.id}
                          className={isNumeric ? "num" : undefined}
                          aria-sort={ariaSort(sorted, canSort)}
                          scope="col"
                        >
                          {header.isPlaceholder ? null : canSort ? (
                            <button onClick={header.column.getToggleSortingHandler()}>
                              <table.FlexRender header={header} />
                              <span className="sortmark" aria-hidden="true">
                                {sorted ? SORT_MARK[sorted] : ""}
                              </span>
                            </button>
                          ) : (
                            <table.FlexRender header={header} />
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {isLoading && !rows ? (
                  <tr>
                    <td colSpan={columns.length} className="loading">
                      Loading…
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <tr key={row.id}>
                      {row.getAllCells().map((cell) => (
                        <td key={cell.id} className={cellClass(cell.column.id, numeric)}>
                          <table.FlexRender cell={cell} />
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <div className="tablefoot">
              <span>
                Showing {formatNumber(first)}–{formatNumber(last)} of {formatNumber(total)}
              </span>
              <div className="pager">
                <button
                  className="btn secondary"
                  onClick={() => table.previousPage()}
                  disabled={!table.getCanPreviousPage()}
                >
                  Previous
                </button>
                <span>
                  Page {query.page} of {Math.max(1, table.getPageCount())}
                </span>
                <button className="btn secondary" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </>
  );
}
