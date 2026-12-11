import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { mockApi, queryDefaults } from "../../test/finance";
import { useDeals } from "./queries";

function page(number: number, ids: number[], total: number) {
  const items = ids.map((id) => ({ id, name: `Deal ${id}`, stage: "proposal", organization: { id: 1, name: "Acme" } }));
  return { items, total, page: number, page_size: 100 };
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: queryDefaults })}>{children}</QueryClientProvider>
  );
}

describe("the deal picker's open deals (R87)", () => {
  it("reads every page of this app's list of open deals, not only the first 100", async () => {
    const ids = Array.from({ length: 230 }, (_, at) => at + 1);
    const calls = mockApi({
      "GET /deals?open=true&sort=name&page=1&page_size=100": page(1, ids.slice(0, 100), 230),
      "GET /deals?open=true&sort=name&page=2&page_size=100": page(2, ids.slice(100, 200), 230),
      "GET /deals?open=true&sort=name&page=3&page_size=100": page(3, ids.slice(200), 230),
    });
    const { result } = renderHook(() => useDeals(), { wrapper });

    await waitFor(() => expect(result.current.data).toHaveLength(230));
    expect(result.current.data?.[229]).toEqual({
      id: 230,
      name: "Deal 230",
      stage: "proposal",
      organization_name: "Acme",
    });
    expect(calls).toHaveLength(3);
  });

  it("reads one page when they fit in it, and gives a deal with no organization no hint", async () => {
    const one = {
      items: [{ id: 7, name: "Kiosks", stage: "new", organization: null }],
      total: 1,
      page: 1,
      page_size: 100,
    };
    const calls = mockApi({ "GET /deals?open=true&sort=name&page=1&page_size=100": one });
    const { result } = renderHook(() => useDeals(), { wrapper });

    await waitFor(() =>
      expect(result.current.data).toEqual([{ id: 7, name: "Kiosks", stage: "new", organization_name: null }]),
    );
    expect(calls).toHaveLength(1);
  });
});
