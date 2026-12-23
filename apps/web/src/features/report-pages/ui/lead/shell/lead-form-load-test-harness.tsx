import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";
import { type Mock, vi } from "vitest";

import { SessionContext } from "../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import { makeReportSectionFixture } from "../../../../../test-utils/report-section-fixtures";
import { LeadReportAssistantStore } from "../../lead-report-assistant-store";

interface LeadLoadHarnessOptions {
  readonly byPeriodQueryFn?: (input: unknown) => unknown;
  readonly activeQueryFn?: () => unknown;
  readonly historyQueryFn?: () => unknown;
  readonly viewSettingsQueryFn?: () => unknown;
  readonly crossAuthorsQueryFn?: () => unknown;
  readonly crossAuthorContentQueryFn?: () => unknown;
  readonly statusOverviewQueryFn?: () => unknown;
}

interface LeadLoadHarnessResult {
  readonly Wrapper: (props: { readonly children: ReactNode }) => JSX.Element;
  readonly queryClient: QueryClient;
  readonly section: ReportSectionReadModel;
  readonly activeQuery: Mock<() => unknown>;
  readonly historyQuery: Mock<() => unknown>;
  readonly sectionQuery: Mock<(input: unknown) => unknown>;
  readonly viewSettingsQuery: Mock<() => unknown>;
  readonly crossAuthorsQuery: Mock<() => unknown>;
}

export function buildLeadLoadHarness(opts: LeadLoadHarnessOptions = {}): LeadLoadHarnessResult {
  const section = makeReportSectionFixture();
  const activeQuery = vi.fn(opts.activeQueryFn ?? (() => makeReportSectionFixture()));
  const historyQuery = vi.fn(opts.historyQueryFn ?? (() => ({ items: [], nextCursor: null })));
  const viewSettingsQuery = vi.fn(
    opts.viewSettingsQueryFn ?? (() => ({ unifiedActivityView: false })),
  );
  const crossAuthorsQuery = vi.fn(opts.crossAuthorsQueryFn ?? (() => []));
  const sectionQuery = vi.fn(
    opts.byPeriodQueryFn ??
      (() => ({
        section: makeReportSectionFixture(),
        readOnly: false,
        canRequestReopen: false,
        publishedLineage: { itemStableIds: [], decisionStableIds: [] },
      })),
  );
  const { proxy } = createMockTRPC([
    {
      path: ["ai", "availability"],
      query: { availability: "not_configured" },
    },
    {
      path: ["reports", "getActive"],
      query: activeQuery,
    },
    { path: ["reports", "myHistory"], query: historyQuery },
    { path: ["reports", "saveDraft"], mutation: true },
    { path: ["reports", "submit"], mutation: true },
    {
      path: ["leadForm", "byPeriod"],
      queryByInput: sectionQuery,
    },
    { path: ["review", "leadItemComment"], mutation: true },
    {
      path: ["review", "leadItemDiscussion"],
      query: { status: "available", comments: [] },
    },
    {
      path: ["leadForm", "statusOverview"],
      query:
        opts.statusOverviewQueryFn ??
        (() => ({
          current: {
            reportId: section.reportId,
            periodStart: new Date("2026-08-31T00:00:00.000Z"),
            periodEnd: new Date("2026-09-06T00:00:00.000Z"),
            section: makeReportSectionFixture(),
          },
          predecessor: { availability: "unavailable", reason: "no_predecessor" },
        })),
    },
    {
      path: ["leadForm", "openWork"],
      query: { occurrences: [], nextCursor: null },
    },
    {
      path: ["leadForm", "viewSettings"],
      query: viewSettingsQuery,
    },
    { path: ["leadForm", "revoke"], mutation: true },
    { path: ["leadForm", "fillFrom"], mutation: true },
    { path: ["leadForm", "requestReopen"], mutation: true },
    { path: ["leadForm", "resolvePlan"], mutation: true },
    { path: ["leadForm", "restorePlan"], mutation: true },
    { path: ["leadForm", "promotePlan"], mutation: true },
    { path: ["leadForm", "assistant"], mutation: true },
    { path: ["leadForm", "crossAuthors"], query: crossAuthorsQuery },
    { path: ["leadForm", "crossAuthorContent"], query: opts.crossAuthorContentQueryFn ?? [] },
  ]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>
          <SessionContext.Provider
            value={{
              user: {
                id: "test-lead",
                name: "Test Lead",
                email: "lead@example.test",
                role: "lead",
              },
              organization: null,
              isLoading: false,
              isAuthenticated: true,
            }}
          >
            <LeadReportAssistantStore>{children}</LeadReportAssistantStore>
          </SessionContext.Provider>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }

  return {
    Wrapper,
    queryClient,
    section,
    activeQuery,
    historyQuery,
    sectionQuery,
    viewSettingsQuery,
    crossAuthorsQuery,
  };
}
