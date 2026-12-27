// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import {
  StaleReadsProvider,
  useCombinedStaleRead,
} from "../../../../shared/ui/feedback/stale-data/stale-reads-registry";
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

function publicationWrapper(ask: () => unknown) {
  const { proxy } = createMockTRPC([{ path: ["reports", "compiledHistory"], queryByInput: ask }]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { readonly children: ReactNode }) => (
    <I18nProvider initialLocale="en">
      <QueryClientProvider client={client}>
        <StaleReadsProvider>
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </StaleReadsProvider>
      </QueryClientProvider>
    </I18nProvider>
  );
}

it("asks by id for a closed report the history list leaves out", async () => {
  const ask = vi.fn(() => ({
    organizationTimeZone: "Europe/Moscow",
    entries: [{ reportId: REPORT_ID, publishedAt: PUBLISHED_AT, publishedByName: "Ivanov Ivan" }],
  }));
  const wrapper = publicationWrapper(ask);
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

it("drops a failed lookup once the archive list supplies the publication", async () => {
  const ask = vi.fn().mockRejectedValue(new Error("offline"));
  const wrapper = publicationWrapper(ask);
  const entry = {
    reportId: REPORT_ID,
    periodStart: new Date("2026-12-14"),
    periodEnd: new Date("2026-12-20"),
    publishedAt: PUBLISHED_AT,
    archived: true,
    reopened: false,
    publishedByName: null,
    trafficLights: { green: 1, yellow: 0, red: 0, empty: 0 },
    markedWithoutRiskCount: 0,
    itemCount: 1,
    riskCount: 0,
    decisionCount: 0,
    priorityCount: 0,
    productCount: 1,
    sectionCount: 1,
  };
  const { result, rerender } = renderHook(
    (listed: boolean) => {
      const publication = useReportPublication(
        { organizationTimeZone: "UTC", entries: listed ? [entry] : [] },
        ARCHIVED,
      );
      return { publication, stale: useCombinedStaleRead() };
    },
    { wrapper, initialProps: false },
  );
  await waitFor(() => {
    expect(result.current.stale?.missing).toBe("Period history not loaded yet");
  });
  rerender(true);
  expect(result.current.publication?.publishedAt).toEqual(PUBLISHED_AT);
  expect(result.current.stale).toBeUndefined();
  expect(ask).toHaveBeenCalledOnce();
});
