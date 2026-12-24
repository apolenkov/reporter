"use client";

import { useQuery } from "@tanstack/react-query";
import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { ReactNode } from "react";
import { type JSX, useMemo } from "react";

import type { AppLocale } from "../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { isLead } from "../../../shared/lib/auth/role-predicates";
import { useSession } from "../../../shared/lib/auth/session-provider";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { useMissingSlidesReport } from "../../../shared/ui/feedback/page-state/use-missing-slides-report";
import {
  DocumentActionGroup,
  ReportToolbar,
} from "../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import { useReportShellUrlState } from "../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { ExportPdfButton } from "../../pdf-export";
import { type ReportPublication, useReportPublication, WeeklyReportPage } from "../../report-pages";
import { HeadSlidesClient, useSlidesPreload } from "../../slides";
import { deriveViewerPeriods } from "./derive-viewer-periods";
import { useStatusEntryRecovery, VIEWER_STRIP_PARAMS } from "./use-status-entry-recovery";
import { deriveViewerAuthority, ViewerAuthorityLabel } from "./viewer-authority-label";
import { ViewerShellControls } from "./viewer-shell-controls";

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

interface ViewerChrome {
  readonly liveLabel: string | undefined;
  readonly headerContextLabel: ReactNode;
  readonly exportPdf: ReactNode;
  readonly contextControls: ReactNode;
  // Report display data only; the authority row is resolved from it.
  readonly isLoading: boolean;
  // The export action additionally waits for the session role.
  readonly documentActionsLoading: boolean;
}

function ViewerAuthoritySkeleton() {
  return (
    <div
      data-testid="viewer-authority-skeleton"
      className="flex min-w-0 flex-wrap items-center gap-2"
      aria-hidden="true"
    >
      <Skeleton className="h-4 w-52" />
      <Skeleton className="h-6 w-20 rounded-[var(--radius-pill)]" />
    </div>
  );
}

function ViewerSlidesView({
  reportId,
  reportScope,
  chrome,
}: {
  readonly reportId: string;
  readonly reportScope: "lead" | "product";
  readonly chrome: ViewerChrome;
}) {
  const t = useTranslations("headReports");
  return (
    <>
      <header
        data-layout-key="weekly-report-header"
        data-layout-stability="position-size"
        className="flex min-h-32 flex-wrap items-center justify-between gap-4 sm:min-h-0"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
            {t("shell.statusReport")}
          </h1>
          {chrome.isLoading ? <ViewerAuthoritySkeleton /> : chrome.headerContextLabel}
        </div>
        <DocumentActionGroup>
          {chrome.documentActionsLoading ? (
            <Skeleton
              data-testid="viewer-document-action-skeleton"
              className="h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] rounded-[var(--radius-pill)]"
            />
          ) : (
            chrome.exportPdf
          )}
        </DocumentActionGroup>
      </header>
      <ReportToolbar contextControls={chrome.contextControls} layoutKey="report-context-toolbar" />
      <HeadSlidesClient reportId={reportId} scope={reportScope} enableActivity={false} />
    </>
  );
}

function ViewerReportBody({
  reportId,
  mode,
  authorId,
  reportScope,
  chrome,
  publication,
}: {
  readonly reportId: string;
  readonly mode: "form" | "slides";
  readonly authorId: string | undefined;
  readonly reportScope: "lead" | "product";
  readonly chrome: ViewerChrome;
  readonly publication: ReportPublication | undefined;
}) {
  return (
    <div
      className="space-y-4"
      data-layout-key={mode === "slides" ? "report-page" : undefined}
      data-layout-stability={mode === "slides" ? "position-width" : undefined}
    >
      {mode === "slides" ? (
        <ViewerSlidesView reportId={reportId} reportScope={reportScope} chrome={chrome} />
      ) : (
        <div className="min-w-0">
          <WeeklyReportPage
            reportId={reportId}
            authorId={authorId}
            scope={reportScope}
            documentActionsLeading={chrome.exportPdf}
            contextControls={chrome.contextControls}
            headerContextLabel={chrome.headerContextLabel}
            liveLabel={chrome.liveLabel}
            publication={publication}
            loadingAudience="viewer"
          />
        </div>
      )}
    </div>
  );
}

// A no-period response carries neither an authority state nor an exportable
// reportId, so both chrome slots stay empty for it.
function deriveViewerDisplay(
  displayed: WeeklyReportGetResponse | undefined,
  canExportPdf: boolean,
  mode: ViewerReportShellProps["mode"],
  locale: AppLocale,
): {
  readonly headerContextLabel: ReactNode;
  readonly liveLabel: string | undefined;
  readonly exportPdf: ReactNode;
} {
  if (!displayed || displayed.status === "no-period") {
    return { headerContextLabel: undefined, liveLabel: undefined, exportPdf: undefined };
  }
  const authority = deriveViewerAuthority(displayed.periodStatus, locale);
  return {
    // Form mode states readiness once inside the report header; slides keep
    // their own authority label.
    headerContextLabel:
      mode === "form" ? undefined : <ViewerAuthorityLabel authority={authority} />,
    liveLabel: displayed.periodStatus === "reopened" ? authority.stateLabel : undefined,
    exportPdf:
      canExportPdf && displayed.periodStatus === "published" ? (
        <ExportPdfButton reportId={displayed.reportId} periodStatus={displayed.periodStatus} />
      ) : undefined,
  };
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

  // The mounted form/slides child reports ordinary displayedQ failures. The
  // shell owns only the recovery failure, where it replaces that child.
  useQueryErrorHandler(historyQ, {
    event: "viewerReport.compiledHistory.load_failed",
    component: "ViewerReportShell",
    procedure: "reports.compiledHistory",
  });
  useQueryErrorHandler(
    {
      isError: shouldRecover && displayedQ.isError,
      isSuccess: displayedQ.isSuccess,
      error: displayedQ.error,
    },
    {
      event: "viewerReport.get.load_failed",
      component: "ViewerReportShell",
      procedure: "weeklyReport.get",
    },
  );

  const periods = useMemo(
    () => deriveViewerPeriods(historyQ.data?.entries, displayedQ.data, reportId, locale),
    [historyQ.data, displayedQ.data, reportId, locale],
  );

  const publication = useReportPublication(historyQ.data, displayedQ.data);

  if (shouldRecover) return <ViewerRecoveryNotice />;
  if (missingReport) return missingReport;

  const chrome: ViewerChrome = {
    ...deriveViewerDisplay(
      displayedQ.data,
      session.user !== null && !isLead(session.user.role),
      mode,
      locale,
    ),
    isLoading: displayedQ.isLoading,
    documentActionsLoading: isDocumentActionsPending(
      displayedQ.data,
      displayedQ.isLoading,
      session.isLoading,
    ),
    contextControls: (
      <ViewerShellControls
        reportId={reportId}
        mode={mode}
        periods={periods}
        urlState={urlState}
        historyError={historyQ.isError}
        historyTruncated={historyQ.data?.truncated === true}
        historyLoading={historyQ.isLoading}
      />
    ),
  };

  return (
    <ViewerReportBody
      reportId={reportId}
      mode={mode}
      authorId={authorId}
      reportScope={urlState.scope === "lead" ? "lead" : "product"}
      chrome={chrome}
      publication={publication}
    />
  );
}
