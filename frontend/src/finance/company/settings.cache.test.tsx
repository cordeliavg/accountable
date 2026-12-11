/**
 * The company's settings and each person's own (R51) are kept apart in the browser's cache: the
 * course kept the company's under ["settings"], which is this app's key for the person's own, so
 * a save of one would have put it in the other's place (docs/changes/quotes/plan.md, Risk 2).
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { mockApi, queryDefaults } from "../../test/finance";
import { SETTINGS_KEY, useSaveSettings, type CompanySettings } from "./settings";

const MINE = { dashboard_range: "6m", theme: "dark" };

const SAVED: CompanySettings = {
  opening_balance_cents: null,
  opening_balance_on: null,
  company_name: "Plainsong Systems",
  address: null,
  email: null,
  phone: null,
  tax_label: "Sales tax",
  tax_rate: "8.875",
  payment_terms_days: 30,
  quote_prefix: "QT-",
  invoice_prefix: "INV-",
  invoice_design: "banner",
  accent_color: "#0E6B6B",
  logo: null,
  updated_at: "2026-12-02T15:00:00Z",
  updated_by: null,
};

describe("the company's settings in the cache", () => {
  it("are kept under their own key, so saving them leaves the person's own settings as they were", async () => {
    const client = new QueryClient({ defaultOptions: queryDefaults });
    client.setQueryData(["settings"], MINE);
    const calls = mockApi({ "PATCH /company": SAVED, "GET /settings": MINE });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useSaveSettings(), { wrapper });

    await act(() => result.current.mutateAsync({ ...SAVED, logo: undefined }));

    expect(SETTINGS_KEY).toEqual(["company"]);
    expect(client.getQueryData(["company"])).toEqual(SAVED);
    expect(client.getQueryData(["settings"])).toEqual(MINE);
    expect(calls.map((call) => `${call.method} ${call.path}`)).toEqual(["PATCH /company"]);
  });
});
