import type { SessionState } from "../../../../shared/lib/auth/session-provider";
import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import {
  makeWeeklyReportData,
  REPORT_ID,
} from "../../../report-pages/ui/weekly/tests/weekly-report-page-harness";

export const missing = new Set<string>();
export const link = { offline: false };
// Enough of every answer for each screen to show loaded data.
const STAGE = {
  stageId: "55555555-5555-4555-8555-555555555555",
  stageName: "Development",
  sortOrder: 1,
};
// The lead has a product, so there is something to type a record about.
const SECTION = makeReportSectionFixture({
  projects: [
    {
      projectId: "44444444-4444-4444-8444-444444444444",
      projectName: "Test Product",
      ownerGroupId: null,
      trafficLight: "green",
      ownedStages: [STAGE],
      stageSet: [STAGE],
    },
  ],
});
const PERIODS = { periods: [], nextCursor: null };
const REPORT = { ...makeWeeklyReportData("open"), organizationTimeZone: "UTC" };
const DATA: Record<string, unknown> = {
  "weeklyReport.get": REPORT,
  "ai.availability": { availability: "available" },
  "reports.getActive": SECTION,
  "reports.myHistory": { items: [], nextCursor: null },
  "leadForm.byPeriod": {
    section: SECTION,
    readOnly: false,
    canRequestReopen: false,
    publishedLineage: { itemStableIds: [], decisionStableIds: [] },
  },
  "leadForm.statusOverview": {
    current: {
      reportId: SECTION.reportId,
      periodStart: new Date("2026-08-31T00:00:00.000Z"),
      periodEnd: new Date("2026-09-06T00:00:00.000Z"),
      section: SECTION,
    },
    predecessor: { availability: "unavailable", reason: "no_predecessor" },
  },
  "leadForm.openWork": { occurrences: [], nextCursor: null },
  "leadForm.viewSettings": { unifiedActivityView: false },
  "leadForm.crossAuthors": [],
  "leadForm.crossAuthorContent": [],
  "review.leadItemDiscussion": { status: "available", comments: [] },
  "reports.compiledHistory": { entries: [], truncated: false },
  "review.dashboard": [],
  "activity.live": { reportId: REPORT_ID, periodStatus: "open", rows: [] },
  "analytics.trafficLightHistory": {
    periods: [],
    rows: [],
    openRisks: [],
    newRisksWithoutProduct: [],
  },
  "analytics.leadVelocity": [],
  "admin.listReopenRequests": { items: [], nextCursor: null },
  "admin.pendingReopenCount": { count: 0 },
  "admin.dlqCount": { count: 0, byQueue: [] },
  "admin.jobs.listFailed": { jobs: [], nextCursor: null },
  "admin.jobs.listPdfRecovery": { items: [], nextCursor: null },
  "admin.actionLog.list": { items: [], nextCursor: null },
  "admin.listPeriodsByState": PERIODS,
  "admin.listStageAssignmentCounts": [],
  "admin.listProductGroupOwnership": [],
  "admin.listStages": [],
  "projectActivity.list": [],
  "admin.snapshot": {
    users: [],
    groups: [],
    projects: [],
    periods: [],
    reminderRules: [],
    reminderExecutions: [],
    policies: [],
  },
  "admin.getSettings": {
    autoCreatePeriods: true,
    defaultDeadlineDays: 5,
    periodLengthDays: 7,
    workingDays: [1, 2],
    gracePeriodHours: 0,
    allowLateSubmissions: true,
    autoPublishAfterDeadline: false,
    autoArchiveWeeksAfterPublish: 8,
    defaultTimezone: "UTC",
    defaultReminderAudience: "all",
    notificationFromEmail: null,
    notifyLeadOnReturnedSection: false,
    deadlineTime: "18:00",
  },
  "admin.getOrganization": {
    id: "singleton",
    shortName: "Demo",
    fullName: "Example Department",
    createdAt: new Date("2026-05-10T00:00:00Z"),
    updatedAt: new Date("2026-05-10T00:00:00Z"),
  },
  "admin.aiProvider.get": {
    enabled: true,
    availability: "available",
    runtimeFailure: null,
    activeRevisionId: null,
    profileCapabilities: [],
    active: null,
    revisions: [],
  },
  "admin.aiPrompts.list": { features: [] },
};

function read(path: string) {
  return () => {
    if (link.offline) return Promise.reject(new Error("offline"));
    if (!(path in DATA)) missing.add(path);
    return Promise.resolve(path in DATA ? DATA[path] : null);
  };
}

export function node(path: readonly string[]): unknown {
  const name = path.join(".");
  const key = [[...path]];
  const calls: Record<string, unknown> = {
    queryOptions: (input: unknown, options: object = {}) => ({
      ...options,
      queryKey: [...key, { input }],
      queryFn: read(name),
    }),
    infiniteQueryOptions: (input: unknown) => ({
      queryKey: [...key, { input, type: "infinite" }],
      queryFn: read(name),
      initialPageParam: undefined,
      getNextPageParam: () => undefined,
    }),
    mutationOptions: (options: object = {}) => ({ ...options, mutationFn: read(name) }),
    pathFilter: (filters: object = {}) => ({ ...filters, queryKey: key }),
    queryFilter: () => ({ queryKey: key }),
    infiniteQueryFilter: () => ({ queryKey: key }),
    queryKey: () => key,
    infiniteQueryKey: () => key,
  };
  return new Proxy(calls, {
    get: (target, property: string) => target[property] ?? node([...path, property]),
  });
}

export const SESSION: SessionState = {
  user: { id: "head-1", name: "Head", email: "head@example.com", role: "admin" },
  organization: { shortName: "Demo", fullName: "Example Department", timeZone: "UTC" },
  isLoading: false,
  isAuthenticated: true,
};
