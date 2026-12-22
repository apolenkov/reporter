import { COMPILED_HISTORY_LIMIT } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ArchiveToggle } from "../../../shared/ui/report-shell/archive-toggle";
import { ScopeToggle } from "../../../shared/ui/report-shell/report-breadcrumb/scope-toggle";
import type { ReportShellScopeValue } from "../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { ViewModeToggle } from "../../../shared/ui/report-shell/segmented-toggle/view-mode-toggle";
import { PeriodNavigationSkeleton, PeriodNavigator } from "../../period";
import type { ReportPeriod } from "../../report-sections";

interface ViewerContextControlsProps {
  readonly periods: readonly ReportPeriod[];
  readonly reportId: string;
  readonly urlBuilder: (periodId: string) => string;
  readonly includeArchive: boolean;
  readonly setIncludeArchive: (value: boolean) => void;
  readonly scope: ReportShellScopeValue;
  readonly setScope: (value: ReportShellScopeValue) => void;
  readonly editHref: string;
  readonly slidesHref: string;
  readonly mode: "form" | "slides";
  readonly historyError: boolean;
  readonly historyLoading: boolean;
  readonly historyTruncated: boolean;
}

function ViewerPeriodHistory({
  historyError,
  historyLoading,
  periods,
  reportId,
  urlBuilder,
}: Pick<
  ViewerContextControlsProps,
  "historyError" | "historyLoading" | "periods" | "reportId" | "urlBuilder"
>): JSX.Element | null {
  const t = useTranslations("headReports");
  if (historyError) {
    return (
      <span
        className="text-compact font-medium text-[var(--color-destructive)]"
        role="alert"
        data-testid="viewer-history-error"
      >
        {t("viewer.historyUnavailable")}
      </span>
    );
  }
  if (historyLoading) {
    return <PeriodNavigationSkeleton testId="viewer-period-navigation-skeleton" />;
  }
  if (periods.length === 0) return null;
  return <PeriodNavigator periods={periods} currentPeriodId={reportId} urlBuilder={urlBuilder} />;
}

// Shared by both viewer render paths (page and slides).
export function ViewerContextControls({
  periods,
  reportId,
  urlBuilder,
  includeArchive,
  setIncludeArchive,
  scope,
  setScope,
  editHref,
  slidesHref,
  mode,
  historyError,
  historyLoading,
  historyTruncated,
}: ViewerContextControlsProps): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <>
      <ViewerPeriodHistory
        historyError={historyError}
        historyLoading={historyLoading}
        periods={periods}
        reportId={reportId}
        urlBuilder={urlBuilder}
      />
      {historyTruncated && (
        <span role="status" className="min-w-0 text-compact text-[var(--color-muted-foreground)]">
          {t("viewer.showingLatest", { count: COMPILED_HISTORY_LIMIT })}
        </span>
      )}
      <ArchiveToggle checked={includeArchive} onChange={setIncludeArchive} />
      <div className="grow" aria-hidden="true" />
      <ScopeToggle
        value={scope}
        onChange={setScope}
        allowedScopes={["product", "lead"]}
        ariaLabel={t("viewer.recordScopeAria")}
      />
      <ViewModeToggle
        editHref={editHref}
        slidesHref={slidesHref}
        mode={mode === "slides" ? "slides" : "edit"}
        readOnly
        desktopLabels
      />
    </>
  );
}
