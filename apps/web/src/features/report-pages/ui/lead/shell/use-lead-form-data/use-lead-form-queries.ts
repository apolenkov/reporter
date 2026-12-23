"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { useTranslations } from "../../../../../../i18n/provider";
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
import { useLeadFormRequiredReads } from "./use-lead-form-required-reads";

// The error-relevant slice of a query result, so no whole-hook type crosses a seam.
interface QueryErrorSource {
  readonly isSuccess: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly data: unknown;
}

// A first load that fails has its own block with a retry; a notification is only for a failed refresh.
const refreshToast = (query: QueryErrorSource, prefix: string) =>
  query.data === undefined ? {} : { toastPrefix: prefix };

function isLeadFormUnavailableError(error: unknown): boolean {
  return getClientErrorDetails(error).trpcCode === "NOT_FOUND";
}

export interface LeadFormErrorSources {
  readonly activeQ: QueryErrorSource;
  readonly byPeriodQ: QueryErrorSource;
  readonly historyQ: QueryErrorSource;
  readonly viewSettingsQ: QueryErrorSource;
  readonly crossAuthorsQ: QueryErrorSource;
}

// Registered by the caller, after the navigation effects, so a failing load
// never toasts ahead of a pending redirect.
export function useLeadFormLoadErrors({
  activeQ,
  byPeriodQ,
  historyQ,
  viewSettingsQ,
  crossAuthorsQ,
  pinnedReportId,
  targetReportId,
  sessionRole,
}: LeadFormErrorSources & {
  readonly pinnedReportId: string | undefined;
  readonly targetReportId: string | null;
  readonly sessionRole: SessionUser["role"] | null;
}): void {
  const t = useTranslations("leadShell");
  useQueryErrorHandler(activeQ, {
    event: "leadForm.activeReport.load_failed",
    component: "LeadForm",
    procedure: "reports.getActive",
    context: { reportId: pinnedReportId ?? null },
    ...refreshToast(activeQ, t("queries.failedActive")),
  });

  useQueryErrorHandler(byPeriodQ, {
    event: "leadForm.byPeriod.load_failed",
    component: "LeadForm",
    procedure: "leadForm.byPeriod",
    context: { reportId: targetReportId || null, role: sessionRole },
    ...refreshToast(byPeriodQ, t("queries.failedForm")),
  });

  useQueryErrorHandler(historyQ, {
    event: "leadForm.history.load_failed",
    component: "LeadForm",
    procedure: "reports.myHistory",
    ...refreshToast(historyQ, t("queries.failedHistory")),
  });

  useQueryErrorHandler(viewSettingsQ, {
    event: "leadForm.viewSettings.load_failed",
    component: "LeadForm",
    procedure: "leadForm.viewSettings",
    context: { reportId: targetReportId || null },
    ...refreshToast(viewSettingsQ, t("queries.failedSettings")),
  });

  useQueryErrorHandler(crossAuthorsQ, {
    event: "leadForm.crossAuthors.load_failed",
    component: "LeadForm",
    procedure: "leadForm.crossAuthors",
    context: { reportId: targetReportId || null },
    ...refreshToast(crossAuthorsQ, t("queries.failedCrossAuthors")),
  });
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
  const sectionUnavailable = byPeriodQ.isError && isLeadFormUnavailableError(byPeriodQ.error);
  const readState = useLeadFormRequiredReads({
    scope: targetReportId,
    enabled: sectionFetchEnabled,
    activeData: activeQ.data,
    sectionUnavailable,
    active: activeQ,
    section: byPeriodQ,
    history: historyQ,
    companions: [viewSettingsQ, crossAuthorsQ],
  });

  return {
    activeQ,
    activeReportId,
    activeSectionId,
    targetReportId,
    byPeriodQ,
    refetchSection,
    readState,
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

// Owns every report-scoped read and exposes only plain view/error slices.
export function useLeadFormReports(input: {
  readonly pinnedReportId: string | undefined;
  readonly sectionFetchEnabled: boolean;
}): LeadFormReportsResult {
  const queries = useLeadFormReportQueries(input);
  const { activeQ, byPeriodQ, historyQ, viewSettingsQ, crossAuthorsQ } = queries;
  return {
    errorSources: {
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
    },
    view: buildLeadFormReportsView({
      activeData: activeQ.data,
      activeReportId: queries.activeReportId,
      activeSectionId: queries.activeSectionId,
      targetReportId: queries.targetReportId,
      byPeriodData: byPeriodQ.data,
      readState: queries.readState,
      refetchSection: queries.refetchSection,
      historyData: historyQ.data?.items,
      organizationTimeZone: historyQ.data?.organizationTimeZone,
      settingsData: viewSettingsQ.data,
      crossAuthors: crossAuthorsQ.data,
    }),
  };
}
