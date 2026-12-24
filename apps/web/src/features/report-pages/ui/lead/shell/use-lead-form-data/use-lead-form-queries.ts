"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { useQueryErrorHandler } from "../../../../../../shared/hooks/query/use-query-error-handler";
import type { SessionUser } from "../../../../../../shared/lib/auth/session-provider";
import { getClientErrorDetails } from "../../../../../../shared/lib/errors/client-error-reporting";
import type { TRPCProcedureOutput, TRPCProxy } from "../../../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";
import { withFormSection } from "../../../../../report-sections";
import {
  buildLeadFormReportsView,
  type LeadFormReportsView,
} from "../presentation/lead-form-report-view";
import {
  deriveActiveIds,
  deriveTargetReportId,
} from "../retained-record-copy-form/use-lead-form-data-helpers";
import { type RequiredRead, useLeadFormRequiredReads } from "./use-lead-form-required-reads";

// The error-relevant slice of a query result, so no whole-hook type crosses a seam.
interface QueryErrorSource {
  readonly isSuccess: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly data: unknown;
}

// A missing section or a malformed id: the link opens nothing, and a retry cannot help.
function isLeadFormUnavailableError(error: unknown): boolean {
  return getClientErrorDetails(error).isInvalidLink;
}

export interface LeadFormErrorSources {
  readonly activeQ: QueryErrorSource;
  readonly byPeriodQ: QueryErrorSource;
  readonly historyQ: QueryErrorSource;
  readonly viewSettingsQ: QueryErrorSource;
  readonly crossAuthorsQ: QueryErrorSource;
}

// An empty id names no report in the log context.
const loggedReportId = (reportId: string | null) => (reportId === "" ? null : reportId);

type LeadFormLoadErrorScope = LeadFormErrorSources & {
  readonly pinnedReportId: string | undefined;
  readonly targetReportId: string | null;
  readonly sessionRole: SessionUser["role"] | null;
};

function useLeadFormReportLoadErrors({
  activeQ,
  byPeriodQ,
  historyQ,
  pinnedReportId,
  targetReportId,
  sessionRole,
}: LeadFormLoadErrorScope): void {
  useQueryErrorHandler(activeQ, {
    event: "leadForm.activeReport.load_failed",
    component: "LeadForm",
    procedure: "reports.getActive",
    context: { reportId: pinnedReportId ?? null },
  });

  useQueryErrorHandler(byPeriodQ, {
    event: "leadForm.byPeriod.load_failed",
    component: "LeadForm",
    procedure: "leadForm.byPeriod",
    context: { reportId: loggedReportId(targetReportId), role: sessionRole },
  });

  useQueryErrorHandler(historyQ, {
    event: "leadForm.history.load_failed",
    component: "LeadForm",
    procedure: "reports.myHistory",
  });
}

// Log only: a first load that fails has its own block with a retry, and a failed
// refresh keeps the loaded form under its stale-data notice. Registered by the
// caller, after the navigation effects.
export function useLeadFormLoadErrors(scope: LeadFormLoadErrorScope): void {
  useLeadFormReportLoadErrors(scope);

  useQueryErrorHandler(scope.viewSettingsQ, {
    event: "leadForm.viewSettings.load_failed",
    component: "LeadForm",
    procedure: "leadForm.viewSettings",
    context: { reportId: loggedReportId(scope.targetReportId) },
  });

  useQueryErrorHandler(scope.crossAuthorsQ, {
    event: "leadForm.crossAuthors.load_failed",
    component: "LeadForm",
    procedure: "leadForm.crossAuthors",
    context: { reportId: loggedReportId(scope.targetReportId) },
  });
}

function useByPeriodRead(targetReportId: string | null, sectionFetchEnabled: boolean) {
  const trpc = useTRPC();
  // With no resolvable report the query stays disabled; the reportId inside
  // the options is inert then (never sent), so it is only ever a cache key.
  const byPeriodQ = useQuery({
    ...trpc.leadForm.byPeriod.queryOptions({
      reportId: targetReportId ?? "",
    }),
    enabled: targetReportId !== null && sectionFetchEnabled,
    // The form edits a missing detail as an empty field.
    select: withFormSection,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  const refetchSection = () =>
    byPeriodQ.refetch({ throwOnError: true }).then((result) => result.data?.section.version);
  return { byPeriodQ, refetchSection };
}

function useCompanionReads(targetReportId: string | null, sectionFetchEnabled: boolean) {
  const trpc = useTRPC();
  const historyQ = useQuery(trpc.reports.myHistory.queryOptions({ limit: 50 }));
  const viewSettingsQ = useQuery({
    ...trpc.leadForm.viewSettings.queryOptions(),
    enabled: sectionFetchEnabled,
  });
  const crossAuthorsQ = useQuery({
    ...trpc.leadForm.crossAuthors.queryOptions({
      reportId: targetReportId ?? "",
    }),
    enabled: targetReportId !== null && sectionFetchEnabled,
  });
  return { historyQ, viewSettingsQ, crossAuthorsQ };
}

function useLeadFormReportQueries({
  pinnedReportId,
  sectionFetchEnabled,
}: {
  readonly pinnedReportId: string | undefined;
  readonly sectionFetchEnabled: boolean;
}) {
  const trpc = useTRPC();
  const activeQ = useQuery(trpc.reports.getActive.queryOptions());
  const { activeReportId, activeSectionId } = deriveActiveIds(activeQ.data);
  const targetReportId = deriveTargetReportId(pinnedReportId, activeReportId);
  const { byPeriodQ, refetchSection } = useByPeriodRead(targetReportId, sectionFetchEnabled);
  const { historyQ, viewSettingsQ, crossAuthorsQ } = useCompanionReads(
    targetReportId,
    sectionFetchEnabled,
  );
  const sectionUnavailable = byPeriodQ.isError && isLeadFormUnavailableError(byPeriodQ.error);
  return {
    activeQ,
    activeReportId,
    activeSectionId,
    targetReportId,
    byPeriodQ,
    refetchSection,
    historyQ,
    viewSettingsQ,
    crossAuthorsQ,
    sectionUnavailable,
  };
}

type LeadFormActiveData = TRPCProcedureOutput<TRPCProxy["reports"]["getActive"]> | undefined;
type LeadFormByPeriodData = Omit<
  TRPCProcedureOutput<TRPCProxy["leadForm"]["byPeriod"]>,
  "section"
> & { readonly section: ReportSectionReadModel };
type LeadFormHistoryData =
  TRPCProcedureOutput<TRPCProxy["reports"]["myHistory"]>["items"] | undefined;
type LeadFormCrossAuthorsData =
  TRPCProcedureOutput<TRPCProxy["leadForm"]["crossAuthors"]> | undefined;
type LeadFormRefetchSection = () => Promise<number | undefined>;

export interface LeadFormReportsResult {
  readonly errorSources: LeadFormErrorSources;
  readonly view: LeadFormReportsView<
    LeadFormActiveData,
    LeadFormByPeriodData | undefined,
    LeadFormHistoryData,
    LeadFormCrossAuthorsData,
    LeadFormRefetchSection
  >;
}

interface ReportReadSources {
  readonly targetReportId: string | null;
  readonly sectionUnavailable: boolean;
  readonly activeQ: RequiredRead & { readonly data: ReportSectionReadModel | null | undefined };
  readonly byPeriodQ: RequiredRead;
  readonly historyQ: RequiredRead;
  readonly viewSettingsQ: RequiredRead;
  readonly crossAuthorsQ: RequiredRead;
}

function useReportReadState(queries: ReportReadSources, sectionFetchEnabled: boolean) {
  return useLeadFormRequiredReads({
    scope: queries.targetReportId,
    enabled: sectionFetchEnabled,
    activeData: queries.activeQ.data,
    sectionUnavailable: queries.sectionUnavailable,
    active: queries.activeQ,
    section: queries.byPeriodQ,
    history: queries.historyQ,
    companions: [queries.viewSettingsQ, queries.crossAuthorsQ],
  });
}

function leadFormErrorSources(
  queries: LeadFormErrorSources & { readonly sectionUnavailable: boolean },
): LeadFormErrorSources {
  const { activeQ, byPeriodQ, historyQ, viewSettingsQ, crossAuthorsQ } = queries;
  return {
    activeQ,
    byPeriodQ: {
      isSuccess: byPeriodQ.isSuccess,
      isError: byPeriodQ.isError && !queries.sectionUnavailable,
      error: byPeriodQ.error,
      data: byPeriodQ.data,
    },
    historyQ,
    viewSettingsQ,
    crossAuthorsQ,
  };
}

// Owns every report-scoped read and exposes only plain view/error slices.
export function useLeadFormReports(input: {
  readonly pinnedReportId: string | undefined;
  readonly sectionFetchEnabled: boolean;
}): LeadFormReportsResult {
  const queries = useLeadFormReportQueries(input);
  const readState = useReportReadState(queries, input.sectionFetchEnabled);
  const { activeQ, byPeriodQ, historyQ, viewSettingsQ, crossAuthorsQ } = queries;
  return {
    errorSources: leadFormErrorSources(queries),
    view: buildLeadFormReportsView({
      activeData: activeQ.data,
      activeReportId: queries.activeReportId,
      activeSectionId: queries.activeSectionId,
      targetReportId: queries.targetReportId,
      byPeriodData: byPeriodQ.data,
      readState,
      refetchSection: queries.refetchSection,
      historyData: historyQ.data?.items,
      organizationTimeZone: historyQ.data?.organizationTimeZone,
      settingsData: viewSettingsQ.data,
      crossAuthors: crossAuthorsQ.data,
    }),
  };
}
