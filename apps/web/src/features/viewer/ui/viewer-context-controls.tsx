import { COMPILED_HISTORY_LIMIT } from "@weeklyreport/shared";
import type { JSX, ReactNode } from "react";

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

function ViewerFallbackRow({ children }: { readonly children: ReactNode }): JSX.Element {
  return (
    <div className="flex min-w-0 max-w-full basis-full flex-wrap items-center gap-1.5 md:basis-auto">
      {children}
    </div>
  );
}

function HistoryErrorText() {
  const t = useTranslations("headReports");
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

interface ViewerPeriodHistoryProps extends Pick<
  ViewerContextControlsProps,
  "historyError" | "historyLoading" | "periods" | "reportId" | "urlBuilder"
> {
  readonly trailingControls: ReactNode;
}

function ViewerPeriodHistory({
  historyError,
  historyLoading,
  periods,
  reportId,
  urlBuilder,
  trailingControls,
}: ViewerPeriodHistoryProps): JSX.Element {
  if (historyError || historyLoading) {
    return (
      <ViewerFallbackRow>
        {historyError ? (
          <HistoryErrorText />
        ) : (
          <PeriodNavigationSkeleton testId="viewer-period-navigation-skeleton" />
        )}
        {trailingControls}
      </ViewerFallbackRow>
    );
  }
  if (periods.length === 0) return <ViewerFallbackRow>{trailingControls}</ViewerFallbackRow>;
  return (
    <PeriodNavigator
      periods={periods}
      currentPeriodId={reportId}
      urlBuilder={urlBuilder}
      trailingControls={trailingControls}
    />
  );
}

function HistoryTrailingControls({ controls }: { readonly controls: ViewerContextControlsProps }) {
  const t = useTranslations("headReports");
  return (
    <>
      {controls.historyTruncated && (
        <span role="status" className="min-w-0 text-compact text-[var(--color-muted-foreground)]">
          {t("viewer.showingLatest", { count: COMPILED_HISTORY_LIMIT })}
        </span>
      )}
      <ArchiveToggle checked={controls.includeArchive} onChange={controls.setIncludeArchive} />
    </>
  );
}

function ViewerViewSwitches({ controls }: { readonly controls: ViewerContextControlsProps }) {
  const t = useTranslations("headReports");
  return (
    <>
      <ScopeToggle
        value={controls.scope}
        onChange={controls.setScope}
        allowedScopes={["product", "lead"]}
        ariaLabel={t("viewer.recordScopeAria")}
      />
      <ViewModeToggle
        editHref={controls.editHref}
        slidesHref={controls.slidesHref}
        mode={controls.mode === "slides" ? "slides" : "edit"}
        readOnly
        desktopLabels
      />
    </>
  );
}

// Shared by both viewer render paths (page and slides).
export function ViewerContextControls(controls: ViewerContextControlsProps): JSX.Element {
  return (
    <>
      <ViewerPeriodHistory
        historyError={controls.historyError}
        historyLoading={controls.historyLoading}
        periods={controls.periods}
        reportId={controls.reportId}
        urlBuilder={controls.urlBuilder}
        trailingControls={<HistoryTrailingControls controls={controls} />}
      />
      <div className="grow max-md:hidden" aria-hidden="true" />
      <ViewerViewSwitches controls={controls} />
    </>
  );
}
