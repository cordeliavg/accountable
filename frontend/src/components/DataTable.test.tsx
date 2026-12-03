import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useMemo, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataTable, SEARCH_DELAY_MS, columnHelper, type TableQuery } from "./DataTable";

type Row = { id: number; name: string; value: number };
const helper = columnHelper<Row>();

function Harness({
  rows,
  total,
  onChange,
  page = 1,
}: {
  rows: Row[];
  total: number;
  onChange: (q: TableQuery) => void;
  page?: number;
}) {
  const [query, setQuery] = useState<TableQuery>({ q: "", sort: "name", order: "asc", page });
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("name", { id: "name", header: "Name" }),
        helper.accessor("value", { id: "value", header: "Value" }),
        helper.display({
          id: "actions",
          header: () => <span className="sr-only">Actions</span>,
          enableSorting: false,
          cell: () => null,
        }),
      ]),
    [],
  );
  return (
    <DataTable
      label="Things"
      columns={columns}
      rows={rows}
      total={total}
      isLoading={false}
      query={query}
      onQueryChange={(next) => {
        const merged = { ...query, ...next };
        setQuery(merged);
        onChange(merged);
      }}
      numeric={["value"]}
      searchPlaceholder="Search things"
      empty={{ title: "No things yet", text: "Add your first thing.", action: <button>Add thing</button> }}
    />
  );
}

const rows = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: `Thing ${i + 1}`, value: i }));

afterEach(() => vi.useRealTimers());

describe("DataTable (R7, R11)", () => {
  it("searches after the user stops typing", () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<Harness rows={rows} total={60} onChange={onChange} />);
    const box = screen.getByRole("searchbox", { name: "Search things" });
    fireEvent.change(box, { target: { value: "mex" } });
    fireEvent.change(box, { target: { value: "mexico" } });
    act(() => vi.advanceTimersByTime(SEARCH_DELAY_MS - 50));
    expect(onChange).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(60));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ q: "mexico", sort: "name", order: "asc", page: 1 });
  });

  it("sorts by a heading, and a second click reverses it", () => {
    const onChange = vi.fn();
    render(<Harness rows={rows} total={60} onChange={onChange} />);
    const nameHeader = screen.getByRole("columnheader", { name: /Name/ });
    expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
    fireEvent.click(within(nameHeader).getByRole("button"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "name", order: "desc", page: 1 }));
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Value/ })).getByRole("button"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "value", order: "asc" }));
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Value/ })).getByRole("button"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "value", order: "desc" }));
  });

  it("pages through the rows", () => {
    const onChange = vi.fn();
    render(<Harness rows={rows} total={60} onChange={onChange} />);
    expect(screen.getByText("Showing 1–25 of 60")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expect(screen.getByText("Showing 26–50 of 60")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("goes back to the last page when a delete leaves the current one empty", () => {
    // Page 3 held one row; after deleting it there are 50 rows, so two pages.
    const onChange = vi.fn();
    render(<Harness rows={[]} total={50} page={3} onChange={onChange} />);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expect(screen.queryByText("Showing 51–50 of 50")).not.toBeInTheDocument();
  });

  it("shows an empty state with an Add button", () => {
    render(<Harness rows={[]} total={0} onChange={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "No things yet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add thing" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("says when a search finds nothing, and offers to clear it", () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<Harness rows={[]} total={0} onChange={onChange} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    act(() => vi.advanceTimersByTime(SEARCH_DELAY_MS + 10));
    expect(screen.getByRole("heading", { name: "No results" })).toBeInTheDocument();
    expect(screen.getByText("Nothing matches “zzz”.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ q: "" }));
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(screen.getByRole("heading", { name: "No things yet" })).toBeInTheDocument();
  });
});
