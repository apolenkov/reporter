// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { useReportPublication } from "./use-report-publication";

const REPORT_ID = "11111111-1111-4111-8111-111111111111";
const PUBLISHED_AT = new Date("2026-12-20T09:00:00.000Z");
const ARCHIVED = {
  status: "active",
  reportId: REPORT_ID,
  archived: true,
  periodStatus: "published",
} as unknown as WeeklyReportGetResponse;

it("asks by id for a closed report the history list leaves out", async () => {
  const ask = vi.fn(() => ({
    organizationTimeZone: "Europe/Moscow",
    entries: [{ reportId: REPORT_ID, publishedAt: PUBLISHED_AT, publishedByName: "Ivanov Ivan" }],
  }));
  const { proxy } = createMockTRPC([{ path: ["reports", "compiledHistory"], queryByInput: ask }]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <I18nProvider initialLocale="en">
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    </I18nProvider>
  );
  const list = { organizationTimeZone: "Europe/Moscow", entries: [] };

  const { result } = renderHook(() => useReportPublication(list, ARCHIVED), { wrapper });

  await waitFor(() => {
    expect(result.current).toEqual({
      publishedAt: PUBLISHED_AT,
      publishedByName: "Ivanov Ivan",
      timeZone: "Europe/Moscow",
    });
  });
  expect(ask).toHaveBeenCalledWith({ includeArchive: true, reportId: REPORT_ID });
});
