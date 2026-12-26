import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";
import { type Mock, vi } from "vitest";

import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import { LeadReportAssistantStore } from "../../../lead-report-assistant-store";
import { buildOverviewSection } from "./lead-status-overview.section.fixtures";

interface LeadLoadHarnessOptions {
  /** Give the lead one assigned product in every default read. */
  readonly assigned?: boolean | undefined;
  readonly byPeriodQueryFn?: ((input: unknown) => unknown) | undefined;
  readonly activeQueryFn?: (() => unknown) | undefined;
  readonly historyQueryFn?: (() => unknown) | undefined;
  readonly viewSettingsQueryFn?: (() => unknown) | undefined;
  readonly crossAuthorsQueryFn?: (() => unknown) | undefined;
  readonly crossAuthorContentQueryFn?: (() => unknown) | undefined;
  readonly statusOverviewQueryFn?: (() => unknown) | undefined;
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

// With no assigned product the overview is empty and offers no Submit.
export const makeAssignedSection = (): ReportSectionReadModel => {
  const section = buildOverviewSection({ reportId: makeReportSectionFixture().reportId });
  // Only the first product has a current item, which Submit requires of each one.
  return { ...section, projects: section.projects.slice(0, 1) };
};

const sectionFactory = ({ assigned }: LeadLoadHarnessOptions) =>
  assigned ? makeAssignedSection : () => makeReportSectionFixture();

function queryMocks(opts: LeadLoadHarnessOptions) {
  const makeSection = sectionFactory(opts);
  return {
    activeQuery: vi.fn(opts.activeQueryFn ?? makeSection),
    historyQuery: vi.fn(opts.historyQueryFn ?? (() => ({ items: [], nextCursor: null }))),
    viewSettingsQuery: vi.fn(opts.viewSettingsQueryFn ?? (() => ({ unifiedActivityView: false }))),
    crossAuthorsQuery: vi.fn(opts.crossAuthorsQueryFn ?? (() => [])),
    sectionQuery: vi.fn(
      opts.byPeriodQueryFn ??
        (() => ({
          section: makeSection(),
          readOnly: false,
          canRequestReopen: false,
          publishedLineage: { itemStableIds: [], decisionStableIds: [] },
        })),
    ),
  };
}

type Procedures = Parameters<typeof createMockTRPC>[0];

function overviewOf(section: ReportSectionReadModel, makeSection: () => ReportSectionReadModel) {
  return {
    current: {
      reportId: section.reportId,
      periodStart: new Date("2026-08-31T00:00:00.000Z"),
      periodEnd: new Date("2026-09-06T00:00:00.000Z"),
      section: makeSection(),
    },
    predecessor: { availability: "unavailable", reason: "no_predecessor" },
  };
}

function readProcedures(
  opts: LeadLoadHarnessOptions,
  mocks: ReturnType<typeof queryMocks>,
  section: ReportSectionReadModel,
): Procedures {
  return [
    { path: ["ai", "availability"], query: { availability: "not_configured" } },
    { path: ["reports", "getActive"], query: mocks.activeQuery },
    { path: ["reports", "myHistory"], query: mocks.historyQuery },
    { path: ["leadForm", "byPeriod"], queryByInput: mocks.sectionQuery },
    {
      path: ["review", "leadItemDiscussion"],
      query: { status: "available", comments: [] },
    },
    {
      path: ["leadForm", "statusOverview"],
      query: opts.statusOverviewQueryFn ?? (() => overviewOf(section, sectionFactory(opts))),
    },
    { path: ["leadForm", "openWork"], query: { occurrences: [], nextCursor: null } },
    { path: ["leadForm", "viewSettings"], query: mocks.viewSettingsQuery },
    { path: ["leadForm", "crossAuthors"], query: mocks.crossAuthorsQuery },
    { path: ["leadForm", "crossAuthorContent"], query: opts.crossAuthorContentQueryFn ?? [] },
  ];
}

const WRITE_PROCEDURES: Procedures = [
  { path: ["reports", "saveDraft"], mutation: true },
  { path: ["reports", "submit"], mutation: true },
  { path: ["review", "leadItemComment"], mutation: true },
  { path: ["leadForm", "revoke"], mutation: true },
  { path: ["leadForm", "fillFrom"], mutation: true },
  { path: ["leadForm", "requestReopen"], mutation: true },
  { path: ["leadForm", "resolvePlan"], mutation: true },
  { path: ["leadForm", "restorePlan"], mutation: true },
  { path: ["leadForm", "promotePlan"], mutation: true },
  { path: ["leadForm", "assistant"], mutation: true },
];

function wrapperWith(
  queryClient: QueryClient,
  proxy: ReturnType<typeof createMockTRPC>["proxy"],
): LeadLoadHarnessResult["Wrapper"] {
  return ({ children }) => (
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

export function buildLeadLoadHarness(opts: LeadLoadHarnessOptions = {}): LeadLoadHarnessResult {
  const section = sectionFactory(opts)();
  const mocks = queryMocks(opts);
  const { proxy } = createMockTRPC([...readProcedures(opts, mocks, section), ...WRITE_PROCEDURES]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return { Wrapper: wrapperWith(queryClient, proxy), queryClient, section, ...mocks };
}
