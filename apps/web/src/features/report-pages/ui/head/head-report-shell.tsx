"use client";

import { useQuery } from "@tanstack/react-query";
import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import { type JSX, type RefObject, useMemo, useRef } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useFullscreen } from "../../../../shared/hooks/browser/use-fullscreen";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
  joinPeriodLabel,
} from "../../../../shared/lib/format/format-date";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { useMissingSlidesReport } from "../../../../shared/ui/feedback/page-state/use-missing-slides-report";
import { ReportToolbar } from "../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import {
  type ReportShellScopeValue,
  useReportShellUrlState,
} from "../../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { ExportPdfButton } from "../../../pdf-export";
import { deriveHeadPeriods } from "../../../period";
import type { ReportPeriod } from "../../../report-sections";
import { HeadSlidesClient, SlideFullscreenButton, useSlidesPreload } from "../../../slides";
import type { ReportPublication } from "../report-summary/report-publication";
import { useReportPublication } from "../report-summary/use-report-publication";
import { useReportDocumentTitle } from "../weekly/use-weekly-report-page-effects";
import { WeeklyReportPage } from "../weekly/weekly-report-page/weekly-report-page";
import {
  HEAD_DEPARTMENT_LABEL,
  HeadContextControls,
  type HeadReportMode,
  type HeadSlidesHeaderSummary,
  SlidesModeHeader,
} from "./head-report-chrome";

// Module-scope so the reference is stable across renders — a fresh literal would
// churn the hook's `buildQuery` memoization. The head strips no one-shot markers.
const HEAD_STRIP_PARAMS: readonly string[] = [];

interface HeadReportShellProps {
  readonly reportId: string;
  readonly mode: HeadReportMode;
  readonly authorId?: string | undefined;
  readonly reviewIntent?: boolean | undefined;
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

  const periods: readonly ReportPeriod[] = useMemo(
    () =>
      deriveHeadPeriods(historyQ.data?.entries ?? [], activeQ.data, displayedQ.data, {
        reportId,
        locale,
      }),
    [historyQ.data, activeQ.data, displayedQ.data, reportId, locale],
  );

  return {
    periods,
    displayed: displayedQ.data,
    displayedQ,
    history: historyQ.data,
    historyError: historyQ.isError,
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
  readonly scope: ReportShellScopeValue;
  readonly deckRef: RefObject<HTMLDivElement | null>;
  readonly fullscreenToggleRef: RefObject<HTMLButtonElement | null>;
  readonly isFullscreen: boolean;
  readonly onToggleFullscreen: () => void;
  readonly isLoading: boolean;
  readonly exportPdf: React.ReactNode;
  readonly contextControls: React.ReactNode;
  readonly headerSummary: HeadSlidesHeaderSummary | undefined;
  readonly publication: ReportPublication | undefined;
}

function HeadReportBody(props: HeadReportBodyProps) {
  return (
    <div
      className="space-y-4"
      data-layout-key={props.mode === "slides" ? "report-page" : undefined}
      data-layout-stability={props.mode === "slides" ? "position-width" : undefined}
    >
      {props.mode === "slides" ? (
        <>
          <SlidesModeHeader
            reportId={props.reportId}
            headerContextLabel={HEAD_DEPARTMENT_LABEL}
            exportPdf={props.exportPdf}
            isLoading={props.isLoading}
            summary={props.headerSummary}
          />
          <ReportToolbar
            contextControls={props.contextControls}
            layoutKey="report-context-toolbar"
          />
          <HeadSlidesClient
            reportId={props.reportId}
            scope={props.scope}
            deckRef={props.deckRef}
            fullscreenToggleRef={props.fullscreenToggleRef}
            isFullscreen={props.isFullscreen}
            onToggle={props.onToggleFullscreen}
          />
        </>
      ) : (
        <div className="min-w-0">
          <WeeklyReportPage
            reportId={props.reportId}
            reviewIntent={props.reviewIntent}
            onReviewModeChange={props.onReviewModeChange}
            onNavigateAuthor={props.onNavigateAuthor}
            authorId={props.authorId}
            scope={props.scope}
            documentActionsLeading={props.exportPdf}
            contextControls={props.contextControls}
            headerContextLabel={HEAD_DEPARTMENT_LABEL}
            publication={props.publication}
            loadingAudience="head"
          />
        </div>
      )}
    </div>
  );
}

function lifecycleLabelFor(
  report: { readonly archived: boolean; readonly periodStatus: string },
  t: AppTranslator<"headReports">,
): string {
  if (report.archived) return t("shell.lifecycleArchived");
  if (report.periodStatus === "published") return t("shell.lifecyclePublished");
  return t("shell.lifecycleLive");
}

export function HeadReportShell({ reportId, mode, authorId }: HeadReportShellProps): JSX.Element {
  // Scope + archive filter in the URL so refresh/shared links restore them.
  const urlState = useReportShellUrlState({ stripParams: HEAD_STRIP_PARAMS });
  const deckRef = useRef<HTMLDivElement>(null);
  const fullscreenToggleRef = useRef<HTMLButtonElement>(null);
  const fullscreen = useFullscreen(deckRef, fullscreenToggleRef, mode === "slides");
  useSlidesPreload("head");
  const { periods, displayed, displayedQ, history, historyError, historyTruncated, isLoading } =
    useHeadPeriodData(reportId, urlState.includeArchive);
  const missingReport = useMissingSlidesReport(displayedQ, mode, "HeadReportShell");
  const locale = useAppLocale();
  const tHead = useTranslations("headReports");
  const activeDisplayed = displayed?.status === "active" ? displayed : undefined;
  const publication = useReportPublication(history, displayed);
  const headerSummary = useMemo<HeadSlidesHeaderSummary | undefined>(() => {
    if (!activeDisplayed) return undefined;
    const weekLabel =
      locale === "ru"
        ? formatWeekLabel(activeDisplayed.periodStart, locale)
        : (activeDisplayed.weekLabel ?? formatWeekLabel(activeDisplayed.periodStart, locale));
    const dateRange = formatPeriodRangeWithYear(
      activeDisplayed.periodStart,
      activeDisplayed.periodEnd,
      locale,
    );
    return {
      periodLabel: joinPeriodLabel(weekLabel, dateRange, locale),
      lifecycleLabel: lifecycleLabelFor(activeDisplayed, tHead),
      submitted:
        typeof activeDisplayed.submissionCount === "number" ? activeDisplayed.submissionCount : 0,
      total: typeof activeDisplayed.totalLeads === "number" ? activeDisplayed.totalLeads : 0,
    };
  }, [activeDisplayed, locale, tHead]);
  // Slides mode shares the document header, including the browser tab title;
  // document mode sets the same title inside WeeklyReportPage.
  useReportDocumentTitle(mode === "slides" ? activeDisplayed : undefined);

  const exportPdf = renderExportPdf(displayed);
  const contextControls = (
    <HeadContextControls
      periods={periods}
      reportId={reportId}
      mode={mode}
      urlState={urlState}
      historyError={historyError}
      historyTruncated={historyTruncated}
      historyLoading={isLoading}
      fullscreenControl={
        mode === "slides" ? (
          <SlideFullscreenButton
            isFullscreen={fullscreen.isFullscreen}
            onToggle={fullscreen.toggle}
            buttonRef={fullscreenToggleRef}
          />
        ) : undefined
      }
    />
  );

  if (missingReport) return missingReport;

  return (
    <HeadReportBody
      reportId={reportId}
      mode={mode}
      authorId={authorId}
      reviewIntent={urlState.reviewIntent}
      onReviewModeChange={(next) => urlState.setReviewIntent(next === "review")}
      onNavigateAuthor={urlState.navigateAuthor}
      scope={urlState.scope}
      deckRef={deckRef}
      fullscreenToggleRef={fullscreenToggleRef}
      isFullscreen={fullscreen.isFullscreen}
      onToggleFullscreen={fullscreen.toggle}
      isLoading={isLoading}
      exportPdf={exportPdf}
      contextControls={contextControls}
      headerSummary={headerSummary}
      publication={publication}
    />
  );
}
