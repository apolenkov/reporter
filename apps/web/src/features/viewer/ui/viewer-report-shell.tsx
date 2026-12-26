"use client";

import { useQuery } from "@tanstack/react-query";
import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { ReactNode } from "react";
import { type JSX, useMemo } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { isLead } from "../../../shared/lib/auth/role-predicates";
import { useSession } from "../../../shared/lib/auth/session-provider";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { useMissingSlidesReport } from "../../../shared/ui/feedback/page-state/use-missing-slides-report";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import { staleReads } from "../../../shared/ui/feedback/stale-data/stale-reads";
import {
  StaleReadsProvider,
  useCombinedStaleRead,
} from "../../../shared/ui/feedback/stale-data/stale-reads-registry";
import { REPORTS_ROUTE } from "../../../shared/ui/navigation/nav-links/nav-links";
import type { ReportShellUrlState } from "../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { useReportShellUrlState } from "../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { ExportPdfButton } from "../../pdf-export";
import {
  buildReportPageControls,
  type ReportPageControls,
  type ReportPublication,
  type ReportTitlePage,
  SlidesPage,
  useReportPublication,
  WeeklyReportPage,
} from "../../report-pages";
import { useSlidesPreload } from "../../slides";
import { deriveViewerPeriods } from "./derive-viewer-periods";
import {
  useStatusEntryRecovery,
  useViewerLoadErrors,
  useViewerTabTitle,
  VIEWER_STRIP_PARAMS,
} from "./use-status-entry-recovery";

interface ViewerReportShellProps {
  readonly reportId: string;
  readonly mode: "form" | "slides";
  readonly authorId?: string | undefined;
}

// Shown only while the one-shot /reports/latest redirect is in flight, so the
// terminal "invalid link" notice never flashes during recovery.
function ViewerRecoveryNotice() {
  const t = useTranslations("headReports");
  return (
    <p className="py-16 text-center text-sm text-[var(--color-muted-foreground)]" role="status">
      {t("latest.openingText")}
    </p>
  );
}

interface ViewerReportBodyProps {
  readonly reportId: string;
  readonly mode: "form" | "slides";
  readonly authorId: string | undefined;
  readonly controls: ReportPageControls;
  readonly publication: ReportPublication | undefined;
  readonly report: WeeklyReportGetResponse | undefined;
  readonly isLoading: boolean;
  // The export action additionally waits for the session role.
  readonly documentActionsLoading: boolean;
  readonly exportPdf: ReactNode;
  readonly titlePage: ReportTitlePage;
}

function slidesActions({ documentActionsLoading, exportPdf }: ViewerReportBodyProps) {
  return documentActionsLoading ? (
    <Skeleton
      data-testid="viewer-document-action-skeleton"
      className="h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] rounded-[var(--radius-pill)]"
    />
  ) : (
    exportPdf
  );
}

function ViewerReportBody(props: ViewerReportBodyProps) {
  if (props.mode === "slides") {
    return (
      <SlidesPage
        reportId={props.reportId}
        report={props.report}
        loading={props.isLoading}
        controls={props.controls}
        publication={props.publication}
        actions={slidesActions(props)}
        enableActivity={false}
      />
    );
  }
  return <ViewerWeeklyReport {...props} />;
}

function ViewerWeeklyReport(props: ViewerReportBodyProps) {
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
        authorId={props.authorId}
        scope={props.controls.scope}
        exportAction={props.exportPdf ?? null}
        controls={
          props.controls.historyStale ? { ...props.controls, historyStale: stale } : props.controls
        }
        publication={props.publication}
        loadingAudience="viewer"
        titlePage={props.titlePage}
      />
    </div>
  );
}

// A no-period response carries no exportable reportId, so the slot stays empty.
function renderViewerExport(
  displayed: WeeklyReportGetResponse | undefined,
  canExportPdf: boolean,
): ReactNode {
  if (!canExportPdf || !displayed || displayed.status === "no-period") return undefined;
  if (displayed.periodStatus !== "published") return undefined;
  return <ExportPdfButton reportId={displayed.reportId} periodStatus={displayed.periodStatus} />;
}

// The export control is gated by the session role, so the slides action slot
// stays pending after the report data resolves until the session does. A
// no-period response and a terminal display failure never carry that action, so
// they leave the slot empty instead of reserving it.
function isDocumentActionsPending(
  displayed: WeeklyReportGetResponse | undefined,
  reportIsLoading: boolean,
  sessionIsLoading: boolean,
): boolean {
  if (reportIsLoading) {
    return true;
  }
  return sessionIsLoading && displayed !== undefined && displayed.status !== "no-period";
}

interface ViewerReportReadsInput {
  readonly reportId: string;
  readonly mode: "form" | "slides";
}

function useViewerReportReads(props: ViewerReportReadsInput) {
  const locale = useAppLocale();
  const trpc = useTRPC();
  const urlState = useReportShellUrlState({ stripParams: VIEWER_STRIP_PARAMS });
  const historyQ = useQuery(
    trpc.reports.compiledHistory.queryOptions({ includeArchive: urlState.includeArchive }),
  );
  const displayedQ = useQuery(trpc.weeklyReport.get.queryOptions({ reportId: props.reportId }));
  const shouldRecover = useStatusEntryRecovery(displayedQ);
  const missingReport = useMissingSlidesReport(displayedQ, props.mode, "ViewerReportShell");
  useViewerLoadErrors(historyQ, displayedQ, shouldRecover);
  const periods = useMemo(
    () =>
      deriveViewerPeriods(historyQ.data?.entries, displayedQ.data, {
        reportId: props.reportId,
        locale,
      }),
    [historyQ.data, displayedQ.data, props.reportId, locale],
  );
  const publication = useReportPublication(historyQ.data, displayedQ.data);
  return {
    urlState,
    historyQ,
    displayedQ,
    shouldRecover,
    missingReport,
    periods,
    publication,
  };
}

type ViewerHistoryState = Parameters<typeof staleReads>[0][number] & {
  readonly isLoading: boolean;
  readonly data: { readonly truncated: boolean } | undefined;
};

interface ViewerControlsInput {
  readonly reportId: string;
  readonly urlState: ReportShellUrlState;
  readonly periods: ReportPageControls["periods"];
  readonly historyQ: ViewerHistoryState;
}

function viewerControls(props: ViewerControlsInput): ReportPageControls {
  return buildReportPageControls({
    audience: "viewer",
    basePath: REPORTS_ROUTE,
    reportId: props.reportId,
    urlState: props.urlState,
    periods: props.periods,
    currentPeriodId: props.reportId,
    historyError: props.historyQ.isError && props.historyQ.data === undefined,
    historyLoading: props.historyQ.isLoading,
    historyTruncated: props.historyQ.data?.truncated === true,
    historyStale: staleReads([props.historyQ]) ?? undefined,
  });
}

interface ViewerReportState {
  readonly shouldRecover: boolean;
  readonly missingReport: JSX.Element | null;
  readonly controls: ReportPageControls;
  readonly publication: ReportPublication | undefined;
  readonly report: WeeklyReportGetResponse | undefined;
  readonly isLoading: boolean;
  readonly documentActionsLoading: boolean;
  readonly exportPdf: ReactNode;
  readonly titlePage: ReportTitlePage;
}

function useViewerReportState(reportId: string, mode: "form" | "slides"): ViewerReportState {
  const session = useSession();
  useSlidesPreload("head");
  const reads = useViewerReportReads({ reportId, mode });
  const displayed = reads.displayedQ.data;
  const canExport = session.user !== null && !isLead(session.user.role);
  const titlePage = useViewerTabTitle(displayed, mode);
  return {
    shouldRecover: reads.shouldRecover,
    missingReport: reads.missingReport,
    controls: viewerControls({
      reportId,
      urlState: reads.urlState,
      periods: reads.periods,
      historyQ: reads.historyQ,
    }),
    publication: reads.publication,
    report: displayed,
    isLoading: reads.displayedQ.isLoading,
    documentActionsLoading: isDocumentActionsPending(
      displayed,
      reads.displayedQ.isLoading,
      session.isLoading,
    ),
    exportPdf: renderViewerExport(displayed, canExport),
    titlePage,
  };
}

export function ViewerReportShell({
  reportId,
  mode,
  authorId,
}: ViewerReportShellProps): JSX.Element {
  const state = useViewerReportState(reportId, mode);
  if (state.shouldRecover) return <ViewerRecoveryNotice />;
  if (state.missingReport) return state.missingReport;
  return (
    <StaleReadsProvider>
      <ViewerReportBody
        controls={state.controls}
        reportId={reportId}
        mode={mode}
        authorId={authorId}
        publication={state.publication}
        report={state.report}
        isLoading={state.isLoading}
        documentActionsLoading={state.documentActionsLoading}
        exportPdf={state.exportPdf}
        titlePage={state.titlePage}
      />
    </StaleReadsProvider>
  );
}
