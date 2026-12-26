"use client";

import { useQuery } from "@tanstack/react-query";
import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import { type JSX, useMemo } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { useMissingSlidesReport } from "../../../../shared/ui/feedback/page-state/use-missing-slides-report";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { staleReads } from "../../../../shared/ui/feedback/stale-data/stale-reads";
import {
  StaleReadsProvider,
  useCombinedStaleRead,
} from "../../../../shared/ui/feedback/stale-data/stale-reads-registry";
import { HEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import {
  type ReportShellUrlState,
  useReportShellUrlState,
} from "../../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { ExportPdfButton } from "../../../pdf-export";
import { deriveHeadPeriods, HeadPublishLockAction } from "../../../period";
import type { ReportPeriod } from "../../../report-sections";
import { useSlidesPreload } from "../../../slides";
import {
  buildReportPageControls,
  type ReportPageControls,
} from "../report-page/report-page-controls";
import type { ReportPublication } from "../report-summary/report-publication";
import { useReportPublication } from "../report-summary/use-report-publication";
import { useReportDocumentTitle } from "../weekly/use-weekly-report-page-effects";
import { WeeklyReportPage } from "../weekly/weekly-report-page/weekly-report-page";
import { SlidesPage } from "./slides-page";

// Module-scope so the reference is stable across renders — a fresh literal would
// churn the hook's `buildQuery` memoization. The head strips no one-shot markers.
const HEAD_STRIP_PARAMS: readonly string[] = [];

type HeadReportMode = "form" | "slides";

interface HeadReportShellProps {
  readonly reportId: string;
  readonly mode: HeadReportMode;
  readonly authorId?: string | undefined;
  readonly reviewIntent?: boolean | undefined;
}

interface HeadPeriodQueryState {
  readonly isError: boolean;
  readonly isSuccess: boolean;
  readonly error: unknown;
}

function useHeadPeriodErrors(historyQ: HeadPeriodQueryState, activeQ: HeadPeriodQueryState): void {
  // Log-only: the toolbar already renders the inline "unavailable" state.
  useQueryErrorHandler(historyQ, {
    event: "headReport.compiledHistory.load_failed",
    component: "HeadReportShell",
    procedure: "reports.compiledHistory",
  });
  useQueryErrorHandler(activeQ, {
    event: "headReport.active.load_failed",
    component: "HeadReportShell",
    procedure: "weeklyReport.get",
  });
}

// The displayed period shares its query key with WeeklyReportPage (by
// reportId), so RQ dedupes it. The active period is fetched separately without
// a reportId so the navigator can always return to the active week.
function useHeadPeriodData(reportId: string, includeArchive: boolean) {
  const locale = useAppLocale();
  const trpc = useTRPC();
  const historyQ = useQuery(trpc.reports.compiledHistory.queryOptions({ includeArchive }));
  const displayedQ = useQuery(trpc.weeklyReport.get.queryOptions({ reportId }));
  const activeQ = useQuery(trpc.weeklyReport.get.queryOptions({}));
  useHeadPeriodErrors(historyQ, activeQ);
  const periods: readonly ReportPeriod[] = useMemo(
    () =>
      deriveHeadPeriods(historyQ.data?.entries ?? [], {
        active: activeQ.data,
        displayed: displayedQ.data,
        target: { reportId, locale },
      }),
    [historyQ.data, activeQ.data, displayedQ.data, reportId, locale],
  );
  return {
    periods,
    displayed: displayedQ.data,
    displayedQ,
    history: historyQ.data,
    historyError: historyQ.isError && historyQ.data === undefined,
    historyStale: staleReads([historyQ]) ?? undefined,
    historyTruncated: historyQ.data?.truncated === true,
    isLoading: historyQ.isLoading || displayedQ.isLoading || activeQ.isLoading,
  };
}

// `undefined` (not a null-rendering element) when there is no period, so the
// action groups receive no child at all.
function renderExportPdf(displayed: WeeklyReportGetResponse | undefined): React.ReactNode {
  if (!displayed || displayed.status === "no-period" || displayed.periodStatus !== "published")
    return undefined;
  return <ExportPdfButton reportId={displayed.reportId} periodStatus={displayed.periodStatus} />;
}

interface HeadReportBodyProps extends HeadReportShellProps {
  readonly onReviewModeChange: (mode: "read" | "review") => void;
  readonly onNavigateAuthor: (authorId: string) => void;
  readonly displayed: WeeklyReportGetResponse | undefined;
  readonly isLoading: boolean;
  readonly exportPdf: React.ReactNode;
  readonly controls: ReportPageControls;
  readonly publication: ReportPublication | undefined;
}

function slidesActions({ reportId, isLoading, exportPdf }: HeadReportBodyProps) {
  if (isLoading) {
    return (
      <>
        <Skeleton className="h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] rounded-[var(--radius-pill)]" />
        <Skeleton className="h-[var(--toolbar-control-h)] w-36 rounded-[var(--radius-pill)]" />
      </>
    );
  }
  return (
    <>
      {exportPdf}
      <HeadPublishLockAction reportId={reportId} />
    </>
  );
}

function HeadReportBody(props: HeadReportBodyProps) {
  if (props.mode === "slides") {
    return (
      <SlidesPage
        reportId={props.reportId}
        report={props.displayed}
        loading={props.isLoading}
        controls={props.controls}
        publication={props.publication}
        actions={slidesActions(props)}
      />
    );
  }
  return (
    <StaleReadsProvider>
      <HeadWeeklyReport {...props} />
    </StaleReadsProvider>
  );
}

function HeadWeeklyReport(props: HeadReportBodyProps) {
  const stale = useCombinedStaleRead(props.controls.historyStale);
  return (
    <div className="min-w-0">
      {!props.controls.historyStale && stale ? (
        <StaleDataNotice
          compact
          updatedAt={stale.updatedAt}
          retrying={stale.retrying}
          onRetry={stale.retry}
        />
      ) : null}
      <WeeklyReportPage
        reportId={props.reportId}
        reviewIntent={props.reviewIntent}
        onReviewModeChange={props.onReviewModeChange}
        onNavigateAuthor={props.onNavigateAuthor}
        authorId={props.authorId}
        scope={props.controls.scope}
        exportAction={props.exportPdf}
        controls={
          props.controls.historyStale ? { ...props.controls, historyStale: stale } : props.controls
        }
        publication={props.publication}
        loadingAudience="head"
      />
    </div>
  );
}

function useHeadReportView(reportId: string, mode: HeadReportMode, urlState: ReportShellUrlState) {
  const data = useHeadPeriodData(reportId, urlState.includeArchive);
  const missingReport = useMissingSlidesReport(data.displayedQ, mode, "HeadReportShell");
  const publication = useReportPublication(data.history, data.displayed);
  // Slides mode shares the document header, including the browser tab title;
  // document mode sets the same title inside WeeklyReportPage.
  useReportDocumentTitle(
    mode === "slides" && data.displayed?.status === "active" ? data.displayed : undefined,
    "headReport",
  );
  const controls = buildReportPageControls({
    audience: "head",
    basePath: HEAD_REPORT_ROUTE,
    reportId,
    urlState,
    periods: data.periods,
    historyError: data.historyError,
    historyStale: data.historyStale,
    historyLoading: data.isLoading,
    historyTruncated: data.historyTruncated,
  });
  return {
    missingReport,
    displayed: data.displayed,
    isLoading: data.isLoading,
    exportPdf: renderExportPdf(data.displayed),
    controls,
    publication,
  };
}

export function HeadReportShell({ reportId, mode, authorId }: HeadReportShellProps): JSX.Element {
  // Scope + archive filter in the URL so refresh/shared links restore them.
  const urlState = useReportShellUrlState({ stripParams: HEAD_STRIP_PARAMS });
  useSlidesPreload("head");
  const view = useHeadReportView(reportId, mode, urlState);
  if (view.missingReport) return view.missingReport;
  return (
    <HeadReportBody
      reportId={reportId}
      mode={mode}
      authorId={authorId}
      reviewIntent={urlState.reviewIntent}
      onReviewModeChange={(next) => {
        urlState.setReviewIntent(next === "review");
      }}
      onNavigateAuthor={urlState.navigateAuthor}
      displayed={view.displayed}
      isLoading={view.isLoading}
      exportPdf={view.exportPdf}
      controls={view.controls}
      publication={view.publication}
    />
  );
}
