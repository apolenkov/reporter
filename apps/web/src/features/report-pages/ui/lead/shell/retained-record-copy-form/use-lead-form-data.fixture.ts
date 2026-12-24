import type { ReportSectionReadModel, UserSession } from "@weeklyreport/shared";
import { type Mock, vi } from "vitest";

import type { TRPCProxy } from "../../../../../../shared/lib/trpc/trpc";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import type { CrossAuthorContentRow } from "../../../../../report-sections";
import { makeLeadFormSectionFixture } from "../lead-form-loaded-inputs/lead-form-test-fixtures";

export const REPORT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const SECTION_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
export const USER_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
export const OTHER_USER_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
export const PINNED_REPORT_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

export function makeSection(): ReportSectionReadModel {
  return makeLeadFormSectionFixture({
    reportSectionId: SECTION_ID,
    reportId: REPORT_ID,
    authorId: USER_ID,
  });
}

export interface BuildTRPCResult {
  readonly proxy: TRPCProxy;
  readonly byPeriodSpy: Mock;
  readonly contentSpy: Mock;
}

type Route = Parameters<typeof createMockTRPC>[0][number];

interface QueryFailures {
  viewSettings?: boolean;
  crossAuthors?: boolean;
}

function defaultActive(): unknown {
  return { reportId: REPORT_ID, reportSectionId: SECTION_ID, authorName: "Test Lead" };
}

function commandRoutes(): Route[] {
  return [
    { path: ["leadForm", "retainedIncompleteRecords"] },
    { path: ["leadForm", "statusOverview"] },
    { path: ["leadForm", "assistant"], mutation: true },
    { path: ["leadForm", "resolvePlan"], mutation: true },
    { path: ["leadForm", "restorePlan"], mutation: true },
    { path: ["leadForm", "promotePlan"], mutation: true },
  ];
}

function reportRoutes(active: unknown, failures: QueryFailures): Route[] {
  return [
    { path: ["reports", "getActive"], query: active },
    { path: ["reports", "myHistory"], query: { items: [] } },
    {
      path: ["leadForm", "viewSettings"],
      query: failures.viewSettings
        ? Promise.reject(new Error("view settings failed"))
        : { unifiedActivityView: false },
    },
  ];
}

function byPeriodRoute(spy: Mock, queryFn: ((input: unknown) => unknown) | undefined): Route {
  return {
    path: ["leadForm", "byPeriod"],
    queryByInput: (input: unknown) => {
      spy(input);
      if (queryFn) return queryFn(input);
      return {
        section: makeSection(),
        readOnly: false,
        canRequestReopen: false,
        publishedLineage: { itemStableIds: [], decisionStableIds: [] },
      };
    },
  };
}

type ContentQuery = () =>
  readonly CrossAuthorContentRow[] | Promise<readonly CrossAuthorContentRow[]>;

function crossAuthorRoutes(
  spy: Mock,
  failures: QueryFailures,
  queryFn: ContentQuery | undefined,
): Route[] {
  return [
    {
      path: ["leadForm", "crossAuthors"],
      queryByInput: () =>
        failures.crossAuthors ? Promise.reject(new Error("cross authors failed")) : [],
    },
    {
      path: ["leadForm", "crossAuthorContent"],
      queryByInput: (input: unknown) => {
        spy(input);
        return queryFn ? queryFn() : [];
      },
    },
  ];
}

interface BuildTRPCOptions {
  readonly byPeriodQueryFn?: ((input: unknown) => unknown) | undefined;
  readonly authQueryFn?: (() => UserSession | null) | undefined;
  readonly contentQueryFn?: ContentQuery | undefined;
}

export function buildTRPC(
  active: unknown = defaultActive(),
  failures: QueryFailures = {},
  { byPeriodQueryFn, authQueryFn, contentQueryFn }: BuildTRPCOptions = {},
): BuildTRPCResult {
  const byPeriodSpy = vi.fn();
  const contentSpy = vi.fn();
  const { proxy } = createMockTRPC([
    { path: ["auth", "me"], query: authQueryFn ?? (() => null) },
    ...commandRoutes(),
    ...reportRoutes(active, failures),
    byPeriodRoute(byPeriodSpy, byPeriodQueryFn),
    ...crossAuthorRoutes(contentSpy, failures, contentQueryFn),
  ]);
  return { proxy, byPeriodSpy, contentSpy };
}
