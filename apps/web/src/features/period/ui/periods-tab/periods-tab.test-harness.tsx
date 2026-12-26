import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";
import type { PeriodListItem } from "@weeklyreport/shared";
import type { ReactNode } from "react";

import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { type CapturedMutation, createMockTRPC } from "../../../../test-utils/mock-trpc";
import { makeWeeklyReportFixture } from "../../../../test-utils/report-section-fixtures";
import { PeriodsTab } from "./periods-tab";

// ----- fixtures ------------------------------------------------------

const MS_PER_HOUR = 3_600_000;
const FRESH_PUBLISH_AGE_MS = 2 * MS_PER_HOUR;
const STALE_PUBLISH_AGE_HOURS = 200;
const STALE_PUBLISH_AGE_MS = STALE_PUBLISH_AGE_HOURS * MS_PER_HOUR;

export function makeRow(overrides: Partial<PeriodListItem>): PeriodListItem {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    periodStart: new Date("2026-05-04T00:00:00Z"),
    periodEnd: new Date("2026-05-10T23:59:59Z"),
    deadline: new Date("2026-05-09T18:00:00Z"),
    publishedAt: null,
    periodState: "open",
    periodStatus: "open",
    archived: false,
    autoPublished: false,
    autoArchived: false,
    submittedCount: 3,
    totalCount: 6,
    canReopen: false,
    canArchive: false,
    ...overrides,
  };
}

export const openRow = makeRow({
  id: "11111111-1111-4111-8111-111111111101",
  periodState: "open",
  periodStatus: "open",
});
export const publishedFresh = makeRow({
  id: "11111111-1111-4111-8111-111111111102",
  periodState: "published",
  periodStatus: "published",
  publishedAt: new Date(Date.now() - FRESH_PUBLISH_AGE_MS),
  submittedCount: 6,
  totalCount: 6,
  canReopen: true,
  canArchive: true,
});
export const publishedStale = makeRow({
  id: "11111111-1111-4111-8111-111111111103",
  periodState: "published",
  periodStatus: "published",
  publishedAt: new Date(Date.now() - STALE_PUBLISH_AGE_MS),
  canReopen: false,
  canArchive: true,
});
export const archivedRow = makeRow({
  id: "11111111-1111-4111-8111-111111111104",
  periodState: "archived",
  periodStatus: "published",
  archived: true,
});

export const openReport = {
  ...makeWeeklyReportFixture({
    reportId: openRow.id,
    submissionCount: 3,
    totalLeads: 6,
    publicationReadiness: { approved: 1, reopenRequests: 2 },
  }),
  status: "active" as const,
};

// ----- tRPC test double ----------------------------------------------

interface RenderTabOptions {
  readonly periodLengthDays?: number;
  readonly snapshotIssue?: Parameters<typeof PeriodsTab>[0]["snapshotIssue"];
  readonly active?: PeriodListItem[];
  readonly archive?: PeriodListItem[];
  // Archive page by server input (cursor included); defaults to one page.
  readonly archivePages?: (input: { cursor?: unknown }) => unknown;
  // Active bucket override; called for each active query read.
  readonly activeQuery?: () => unknown;
  readonly activeError?: boolean;
  // Report model the publish dialog reads for its counts.
  readonly report?: () => unknown;
  readonly timeZone?: string;
}

interface RenderTabResult extends RenderResult {
  readonly captured: Record<string, CapturedMutation>;
  readonly qc: QueryClient;
  readonly trpc: TRPCProxy;
}

const PLAIN_QUERY_PATHS = [
  ["review", "dashboard"],
  ["archive", "list"],
  ["reports", "getActive"],
  ["leadForm", "byPeriod"],
  ["leadForm", "statusOverview"],
  ["leadForm", "openWork"],
  ["reports", "myHistory"],
  ["reports", "compiledHistory"],
  ["admin", "snapshot"],
  ["admin", "listReopenRequests"],
  ["admin", "pendingReopenCount"],
  ["admin", "getSettings"],
  ["admin", "getOrganization"],
];

const MUTATION_PATHS = [
  ["admin", "archivePeriod"],
  ["admin", "unarchivePeriod"],
  // admin.createPeriodManual mutation surface.
  ["admin", "createPeriodManual"],
  // Edit-period mutation surface used by the row-level Edit icon.
  ["admin", "updatePeriodManual"],
  // Delete period (draft/scheduled only).
  ["admin", "deleteReport"],
  ["period", "publish"],
  ["period", "reopen"],
];

// The mock calls plain queries without input, so they are the active bucket;
// the archive pages through infiniteQueryOptions with its input.
function periodsByStateQuery(args: RenderTabOptions | undefined) {
  const activeRows = args?.active ?? [openRow, publishedFresh, publishedStale];
  const archiveRows = args?.archive ?? [archivedRow];
  return (input?: { bucket?: string; cursor?: unknown }) => {
    if (input?.bucket !== "archive") {
      if (args?.activeQuery) return args.activeQuery();
      if (args?.activeError) throw new Error("boom");
      return { periods: activeRows, nextCursor: null };
    }
    return args?.archivePages?.(input) ?? { periods: archiveRows, nextCursor: null };
  };
}

function createTabTRPC(args: RenderTabOptions | undefined) {
  return createMockTRPC([
    ...PLAIN_QUERY_PATHS.map((path) => ({ path })),
    { path: ["admin", "listPeriodsByState"], query: periodsByStateQuery(args) },
    ...MUTATION_PATHS.map((path) => ({ path, mutation: true })),
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["weeklyReport", "get"], queryByInput: args?.report ?? (() => openReport) },
  ]);
}

// Each mutation resolves with what its server procedure returns.
const MUTATION_RESULTS = {
  "admin.archivePeriod": { success: true },
  "admin.unarchivePeriod": { success: true },
  "admin.deleteReport": { success: true },
  // createPeriodManual server returns the new row's shape.
  "admin.createPeriodManual": {
    periodId: "11111111-1111-4111-8111-111111111199",
    periodStart: new Date("2026-05-18T00:00:00Z"),
    periodEnd: new Date("2026-05-24T23:59:59Z"),
    deadline: new Date("2026-05-22T15:00:00Z"),
    periodState: "scheduled",
  },
  // updatePeriodManual server returns the updated row.
  "admin.updatePeriodManual": {
    periodId: "11111111-1111-4111-8111-111111111102",
    periodStart: new Date("2026-05-04T00:00:00Z"),
    periodEnd: new Date("2026-05-10T23:59:59Z"),
    deadline: new Date("2026-05-09T18:00:00Z"),
    periodState: "published",
    weekLabel: null,
  },
  "period.publish": { success: true },
  "period.reopen": { success: true },
};

function createWrapper(qc: QueryClient, proxy: TRPCProxy) {
  return ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={qc}>
      <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
}

export function renderTab(args?: RenderTabOptions): RenderTabResult {
  const { proxy, captured } = createTabTRPC(args);
  for (const [name, result] of Object.entries(MUTATION_RESULTS)) {
    expectDefined(captured[name]).mutationFn.mockResolvedValue(result);
  }
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const tab = (
    <PeriodsTab
      snapshotIssue={args?.snapshotIssue}
      timeZone={args?.timeZone ?? "UTC"}
      periodLengthDays={args?.periodLengthDays}
    />
  );
  const result = render(tab, { wrapper: createWrapper(qc, proxy) });
  // qc + the mock proxy let a test wait for a specific query state before it
  // asserts on the rendered surface (an error may not be painted yet).
  return { ...result, captured, qc, trpc: proxy };
}
