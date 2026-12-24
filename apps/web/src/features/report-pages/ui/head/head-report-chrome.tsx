"use client";

import { COMPILED_HISTORY_LIMIT } from "@weeklyreport/shared";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import { type JSX, type ReactNode, useCallback, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { HEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import { ArchiveToggle } from "../../../../shared/ui/report-shell/archive-toggle";
import { ReportBreadcrumb } from "../../../../shared/ui/report-shell/report-breadcrumb/report-breadcrumb";
import {
  DocumentActionGroup,
  ReportToolbarCenterLabel,
} from "../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import { ScopeToggle } from "../../../../shared/ui/report-shell/report-breadcrumb/scope-toggle";
import type { ReportShellUrlState } from "../../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { ViewModeToggle } from "../../../../shared/ui/report-shell/segmented-toggle/view-mode-toggle";
import { HeadPublishLockAction, PeriodNavigationSkeleton, PeriodNavigator } from "../../../period";
import type { ReportPeriod } from "../../../report-sections";

const FALLBACK_DEPARTMENT_LABEL = "WeeklyReport";

export type HeadReportMode = "form" | "slides";

function HeadDepartmentLabel() {
  const t = useTranslations("headReports");
  const sessionState = useContext(SessionContext);
  return (
    <ReportToolbarCenterLabel
      label={sessionState?.organization?.fullName ?? FALLBACK_DEPARTMENT_LABEL}
      detail={t("shell.portfolioReport")}
    />
  );
}

export const HEAD_DEPARTMENT_LABEL = <HeadDepartmentLabel />;

function HeadContextTrailing({
  urlState,
  reportId,
  mode,
  fullscreenControl,
}: {
  readonly urlState: ReportShellUrlState;
  readonly reportId: string;
  readonly mode: HeadReportMode;
  readonly fullscreenControl?: ReactNode;
}) {
  const t = useTranslations("headReports");
  const { buildQuery, scope, setScope } = urlState;
  return (
    <div
      className="flex min-w-0 flex-wrap items-center gap-1.5"
      data-testid="head-context-trailing"
    >
      <ScopeToggle
        value={scope}
        onChange={setScope}
        allowedScopes={["product", "lead"]}
        ariaLabel={t("viewer.recordScopeAria")}
      />
      {fullscreenControl}
      <ViewModeToggle
        editHref={`${HEAD_REPORT_ROUTE}/${encodeURIComponent(reportId)}${buildQuery({ mode: null })}`}
        slidesHref={`${HEAD_REPORT_ROUTE}/${encodeURIComponent(reportId)}${buildQuery({ mode: "slides" })}`}
        mode={mode === "slides" ? "slides" : "edit"}
        readOnly
        desktopLabels
      />
    </div>
  );
}

function HistoryFallbackRow({ children }: { readonly children: ReactNode }): JSX.Element {
  return (
    <div className="flex min-w-0 max-w-full basis-full flex-wrap items-center gap-1.5 md:basis-auto">
      {children}
    </div>
  );
}

function HeadHistoryNavigation({
  historyError,
  historyLoading,
  periods,
  urlBuilder,
  trailingControls,
}: {
  readonly historyError: boolean;
  readonly historyLoading: boolean;
  readonly periods: readonly ReportPeriod[];
  readonly urlBuilder: (periodId: string) => string;
  readonly trailingControls?: ReactNode;
}): JSX.Element | null {
  const t = useTranslations("headReports");
  if (historyError) {
    return (
      <HistoryFallbackRow>
        <span
          className="text-compact font-medium text-[var(--color-destructive)]"
          role="alert"
          data-testid="head-history-error"
        >
          {t("viewer.historyUnavailable")}
        </span>
        {trailingControls}
      </HistoryFallbackRow>
    );
  }
  if (historyLoading) {
    return (
      <HistoryFallbackRow>
        <PeriodNavigationSkeleton testId="head-period-navigation-skeleton" />
        {trailingControls}
      </HistoryFallbackRow>
    );
  }
  if (periods.length > 0) {
    return (
      <PeriodNavigator
        periods={periods}
        urlBuilder={urlBuilder}
        trailingControls={trailingControls}
      />
    );
  }
  return trailingControls ? <HistoryFallbackRow>{trailingControls}</HistoryFallbackRow> : null;
}

export function HeadContextControls({
  periods,
  reportId,
  mode,
  urlState,
  historyError,
  historyLoading,
  historyTruncated,
  fullscreenControl,
}: {
  readonly periods: readonly ReportPeriod[];
  readonly reportId: string;
  readonly mode: HeadReportMode;
  readonly urlState: ReportShellUrlState;
  readonly historyError: boolean;
  readonly historyLoading: boolean;
  readonly historyTruncated: boolean;
  readonly fullscreenControl?: ReactNode;
}): JSX.Element {
  const t = useTranslations("headReports");
  const { buildQuery, includeArchive, setIncludeArchive } = urlState;
  const urlBuilder = useCallback(
    (periodId: string) =>
      `${HEAD_REPORT_ROUTE}/${encodeURIComponent(periodId)}${buildQuery({ review: null })}`,
    [buildQuery],
  );

  const periodTrailing = (
    <>
      {historyTruncated && (
        <span role="status" className="min-w-0 text-xs text-[var(--color-muted-foreground)]">
          {t("viewer.showingLatest", { count: COMPILED_HISTORY_LIMIT })}
        </span>
      )}
      <span className="shrink-0">
        <ArchiveToggle checked={includeArchive} onChange={setIncludeArchive} />
      </span>
    </>
  );

  return (
    <>
      <HeadHistoryNavigation
        historyError={historyError}
        historyLoading={historyLoading}
        periods={periods}
        urlBuilder={urlBuilder}
        trailingControls={periodTrailing}
      />
      <div className="grow max-md:hidden" aria-hidden="true" />
      <HeadContextTrailing
        urlState={urlState}
        reportId={reportId}
        mode={mode}
        fullscreenControl={fullscreenControl}
      />
    </>
  );
}

export interface HeadSlidesHeaderSummary {
  readonly periodLabel: string;
  readonly lifecycleLabel: string;
  readonly submitted: number;
  readonly total: number;
}

function HeaderBreadcrumb({
  summary,
  isLoading,
}: {
  readonly summary: HeadSlidesHeaderSummary | undefined;
  readonly isLoading: boolean;
}): JSX.Element | null {
  if (summary) return <ReportBreadcrumb label={summary.periodLabel} />;
  if (isLoading) return <Skeleton className="h-4 w-48 max-w-full" />;
  return null;
}

export function SlidesModeHeader({
  reportId,
  headerContextLabel,
  exportPdf,
  isLoading,
  summary,
}: {
  readonly reportId: string;
  readonly headerContextLabel: React.ReactNode;
  readonly exportPdf: React.ReactNode;
  readonly isLoading: boolean;
  readonly summary: HeadSlidesHeaderSummary | undefined;
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <header
      data-layout-key="weekly-report-header"
      data-layout-stability="position-size"
      className="flex flex-col items-stretch gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:grid lg:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <HeaderBreadcrumb summary={summary} isLoading={isLoading} />
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
            {t("shell.statusReport")}
          </h1>
          {summary ? (
            <span
              data-testid="head-slides-lifecycle-badge"
              className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--color-success)] px-2.5 py-1 text-xs font-semibold text-[var(--color-primary)]"
            >
              {`${summary.lifecycleLabel} · `}
              {t("reportSummary.submittedRatio", {
                submitted: summary.submitted,
                total: summary.total,
              })}
            </span>
          ) : null}
          {headerContextLabel}
        </div>
      </div>
      <DocumentActionGroup>
        {isLoading ? (
          <>
            <Skeleton className="h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] rounded-[var(--radius-pill)]" />
            <Skeleton className="h-[var(--toolbar-control-h)] w-36 rounded-[var(--radius-pill)]" />
          </>
        ) : (
          <>
            {exportPdf}
            <HeadPublishLockAction reportId={reportId} />
          </>
        )}
      </DocumentActionGroup>
    </header>
  );
}
