import { COMPILED_HISTORY_LIMIT } from "@weeklyreport/shared";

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
}: ViewerContextControlsProps) {
  return (
    <>
      {historyError ? (
        <span
          className="text-xs font-medium text-[var(--color-destructive)]"
          role="alert"
          data-testid="viewer-history-error"
        >
          Period history unavailable
        </span>
      ) : historyLoading ? (
        <PeriodNavigationSkeleton testId="viewer-period-navigation-skeleton" />
      ) : periods.length > 0 ? (
        <PeriodNavigator periods={periods} currentPeriodId={reportId} urlBuilder={urlBuilder} />
      ) : null}
      {historyTruncated && (
        <span role="status" className="min-w-0 text-xs text-[var(--color-muted-foreground)]">
          Showing the latest {COMPILED_HISTORY_LIMIT} periods.
        </span>
      )}
      <ArchiveToggle checked={includeArchive} onChange={setIncludeArchive} />
      <div className="grow" aria-hidden="true" />
      <ScopeToggle
        value={scope}
        onChange={setScope}
        allowedScopes={["product", "lead"]}
        ariaLabel="Record scope"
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
