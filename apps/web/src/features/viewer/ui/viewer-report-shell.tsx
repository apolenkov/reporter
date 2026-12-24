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
import { REPORTS_ROUTE } from "../../../shared/ui/navigation/nav-links/nav-links";
import { useReportShellUrlState } from "../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { ExportPdfButton } from "../../pdf-export";
import {
  buildReportPageControls,
  type ReportPageControls,
  type ReportPublication,
  SlidesPage,
  useReportPublication,
  WeeklyReportPage,
} from "../../report-pages";
import { useSlidesPreload } from "../../slides";
import { deriveViewerPeriods } from "./derive-viewer-periods";
import {
  useStatusEntryRecovery,
  useViewerLoadErrors,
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
  return (
    <div className="min-w-0">
      <WeeklyReportPage
        reportId={props.reportId}
        authorId={props.authorId}
        scope={props.controls.scope}
        exportAction={props.exportPdf ?? null}
        controls={props.controls}
        publication={props.publication}
        loadingAudience="viewer"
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

export function ViewerReportShell({
  reportId,
  mode,
  authorId,
}: ViewerReportShellProps): JSX.Element {
  const locale = useAppLocale();
  const trpc = useTRPC();
  const session = useSession();
  useSlidesPreload("head");

  // Status recovery markers belong only to the entry URL. Strip them from every
  // in-shell navigation so a later failure cannot be mistaken for that race.
  const urlState = useReportShellUrlState({ stripParams: VIEWER_STRIP_PARAMS });

  const historyQ = useQuery(
    trpc.reports.compiledHistory.queryOptions({
      includeArchive: urlState.includeArchive,
    }),
  );
  const displayedQ = useQuery(trpc.weeklyReport.get.queryOptions({ reportId }));
  const shouldRecover = useStatusEntryRecovery(displayedQ);
  const missingReport = useMissingSlidesReport(displayedQ, mode, "ViewerReportShell");

  useViewerLoadErrors(historyQ, displayedQ, shouldRecover);

  const periods = useMemo(
    () => deriveViewerPeriods(historyQ.data?.entries, displayedQ.data, { reportId, locale }),
    [historyQ.data, displayedQ.data, reportId, locale],
  );

  const publication = useReportPublication(historyQ.data, displayedQ.data);

  if (shouldRecover) return <ViewerRecoveryNotice />;
  if (missingReport) return missingReport;

  const controls = buildReportPageControls({
    audience: "viewer",
    basePath: REPORTS_ROUTE,
    reportId,
    urlState,
    periods,
    currentPeriodId: reportId,
    historyError: historyQ.isError,
    historyLoading: historyQ.isLoading,
    historyTruncated: historyQ.data?.truncated === true,
  });

  return (
    <ViewerReportBody
      controls={controls}
      reportId={reportId}
      mode={mode}
      authorId={authorId}
      publication={publication}
      report={displayedQ.data}
      isLoading={displayedQ.isLoading}
      documentActionsLoading={isDocumentActionsPending(
        displayedQ.data,
        displayedQ.isLoading,
        session.isLoading,
      )}
      exportPdf={renderViewerExport(
        displayedQ.data,
        session.user !== null && !isLead(session.user.role),
      )}
    />
  );
}
