import type { AuthorReportSectionReadModel, ReportSectionReadModel } from "@weeklyreport/shared";

import type { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import type { LeadFormOutcomeResult } from "../../../../../report-sections/client";
import { formSectionOf } from "../../../../../report-sections/model/form-section";
import {
  PREDECESSOR_REPORT_ID,
  REPORT_ID,
  type SectionOptions,
} from "./lead-status-overview.section.fixtures";

type Route = Parameters<typeof createMockTRPC>[0][number];
type Captured = ReturnType<typeof createMockTRPC>["captured"];
type SaveDraft = (
  input: unknown,
  current: ReportSectionReadModel,
) => Promise<AuthorReportSectionReadModel>;

export interface RouteOptions extends SectionOptions {
  readonly failOverview?: (() => boolean) | undefined;
  readonly failForm?: (() => boolean) | undefined;
  readonly failOpenWork?: (() => boolean) | undefined;
  readonly waitForForm?: Promise<void>;
  readonly waitForOpenWork?: Promise<void>;
  readonly resolvePlan?:
    ((input: unknown, section: ReportSectionReadModel) => Promise<unknown>) | undefined;
  readonly promotePlan?: (
    input: unknown,
    current: ReportSectionReadModel,
  ) => Promise<LeadFormOutcomeResult>;
  readonly saveDraft?: SaveDraft;
  readonly predecessorItem?: ReportSectionReadModel["items"][number] | undefined;
  readonly predecessorItems?: readonly ReportSectionReadModel["items"][number][] | undefined;
  readonly publishedItemStableIds?: readonly string[];
}

interface SectionStore {
  readonly read: () => AuthorReportSectionReadModel;
  readonly write: (next: AuthorReportSectionReadModel) => AuthorReportSectionReadModel;
}

export function createSectionStore(initial: AuthorReportSectionReadModel): SectionStore {
  let current = initial;
  return {
    read: () => current,
    write: (next) => {
      current = next;
      return next;
    },
  };
}

function predecessorSection(
  section: AuthorReportSectionReadModel,
  items: readonly ReportSectionReadModel["items"][number][],
) {
  return makeReportSectionFixture({
    reportId: PREDECESSOR_REPORT_ID,
    projects: section.projects.map((project) => ({
      projectId: project.projectId,
      projectName: project.projectName,
      trafficLight: project.trafficLight,
      ownedStages: project.ownedStages,
      stageSet: project.stageSet,
    })),
    activities: section.activities,
    items: [...items],
  });
}

function predecessorWeek(
  { predecessorItem, predecessorItems }: RouteOptions,
  section: AuthorReportSectionReadModel,
) {
  if (predecessorItems === undefined && predecessorItem === undefined)
    return { availability: "unavailable" as const, reason: "no_predecessor" as const };
  return {
    availability: "available" as const,
    source: "published" as const,
    reportId: PREDECESSOR_REPORT_ID,
    periodStart: new Date("2026-08-24T00:00:00.000Z"),
    periodEnd: new Date("2026-08-30T00:00:00.000Z"),
    section: predecessorSection(
      section,
      predecessorItems ?? (predecessorItem ? [predecessorItem] : []),
    ),
  };
}

function statusOverviewRoute(
  options: RouteOptions,
  section: AuthorReportSectionReadModel,
  store: SectionStore,
): Route {
  const { reportId = REPORT_ID, failOverview } = options;
  return {
    path: ["leadForm", "statusOverview"],
    queryByInput: () => {
      if (failOverview?.()) throw new Error("Overview refresh failed");
      return {
        current: {
          reportId,
          periodStart: new Date("2026-08-31T00:00:00.000Z"),
          periodEnd: new Date("2026-09-06T00:00:00.000Z"),
          section: store.read(),
        },
        predecessor: predecessorWeek(options, section),
      };
    },
  };
}

function openWorkRoute({ openWork = [], failOpenWork, waitForOpenWork }: RouteOptions): Route {
  return {
    path: ["leadForm", "openWork"],
    query: async () => {
      if (waitForOpenWork) await waitForOpenWork;
      if (failOpenWork?.()) throw new Error("Open work read failed");
      return { occurrences: openWork, nextCursor: null };
    },
  };
}

function byPeriodRoute(
  { failForm, waitForForm, submitted = false, publishedItemStableIds = [] }: RouteOptions,
  store: SectionStore,
): Route {
  return {
    path: ["leadForm", "byPeriod"],
    queryByInput: async () => {
      if (waitForForm) await waitForForm;
      if (failForm?.()) throw new Error("Form read failed");
      return {
        section: store.read(),
        readOnly: false,
        canRequestReopen: submitted,
        publishedLineage: {
          itemStableIds: publishedItemStableIds,
          decisionStableIds: [],
        },
      };
    },
  };
}

function historyRoutes(): Route[] {
  return [
    { path: ["reports", "myHistory"], query: { items: [] } },
    {
      path: ["reports", "compiledHistory"],
      query: {
        entries: [],
        archiveCount: 0,
        completedStreak: 0,
        truncated: false,
        organizationTimeZone: "UTC",
      },
    },
    { path: ["leadForm", "viewSettings"], query: { unifiedActivityView: false } },
    { path: ["leadForm", "crossAuthors"], query: [] },
    { path: ["leadForm", "crossAuthorContent"], query: [] },
    { path: ["ai", "availability"], query: { availability: "unavailable" } },
  ];
}

function mutationRoutes(): Route[] {
  return [
    { path: ["reports", "saveDraft"], mutation: true },
    { path: ["reports", "submit"], mutation: true },
    { path: ["leadForm", "revoke"], mutation: true },
    { path: ["leadForm", "fillFrom"], mutation: true },
    { path: ["leadForm", "requestReopen"], mutation: true },
    { path: ["leadForm", "assistant"], mutation: true },
    { path: ["leadForm", "resolvePlan"], mutation: true },
    { path: ["leadForm", "restorePlan"], mutation: true },
    { path: ["leadForm", "promotePlan"], mutation: true },
  ];
}

export function overviewRoutes(
  options: RouteOptions,
  section: AuthorReportSectionReadModel,
  store: SectionStore,
): Route[] {
  return [
    { path: ["reports", "getActive"], query: () => store.read() },
    { path: ["review", "leadItemComment"], mutation: true },
    { path: ["review", "leadItemDiscussion"], query: { status: "available", comments: [] } },
    statusOverviewRoute(options, section, store),
    openWorkRoute(options),
    byPeriodRoute(options, store),
    ...historyRoutes(),
    ...mutationRoutes(),
  ];
}

function lostResponse(store: SectionStore, error: unknown): never {
  const serverSection = (error as { serverSection?: unknown }).serverSection;
  if (serverSection) store.write(serverSection as AuthorReportSectionReadModel);
  throw error;
}

async function saveThrough(store: SectionStore, saveDraft: SaveDraft, input: unknown) {
  try {
    return store.write(await saveDraft(input, formSectionOf(store.read())));
  } catch (error) {
    return lostResponse(store, error);
  }
}

function echoIntoStore(store: SectionStore, input: unknown) {
  const draft = input as {
    readonly version: number;
    readonly items: ReportSectionReadModel["items"];
  };
  return store.write({
    ...store.read(),
    version: draft.version + 1,
    items: draft.items,
  });
}

export function installMutations(
  captured: Captured,
  store: SectionStore,
  { saveDraft, resolvePlan, promotePlan }: RouteOptions,
): void {
  captured["reports.saveDraft"]?.mutationFn.mockImplementation(async (input: unknown) =>
    saveDraft ? saveThrough(store, saveDraft, input) : echoIntoStore(store, input),
  );
  if (resolvePlan)
    captured["leadForm.resolvePlan"]?.mutationFn.mockImplementation(async (input) => {
      const result = await resolvePlan(input, formSectionOf(store.read())).catch((error: unknown) =>
        lostResponse(store, error),
      );
      const saved = (result as { readonly section?: AuthorReportSectionReadModel } | undefined)
        ?.section;
      if (saved) store.write(saved);
      return result;
    });
  if (promotePlan)
    captured["leadForm.promotePlan"]?.mutationFn.mockImplementation(async (input) => {
      const result = await promotePlan(input, formSectionOf(store.read()));
      store.write(result.section);
      return result;
    });
}
