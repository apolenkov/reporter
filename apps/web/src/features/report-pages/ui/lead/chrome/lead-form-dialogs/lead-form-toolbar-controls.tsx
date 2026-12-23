"use client";

import type { Role } from "@weeklyreport/shared";
import { Separator } from "@weeklyreport/ui/components/ui/separator";
import type { ComponentProps, ReactNode, RefObject } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import type { FullscreenHandle } from "../../../../../../shared/hooks/browser/use-fullscreen";
import { useSession } from "../../../../../../shared/lib/auth/session-provider";
import { LEAD_REPORT_ROUTE } from "../../../../../../shared/ui/navigation/nav-links/nav-links";
import { ArchiveToggle } from "../../../../../../shared/ui/report-shell/archive-toggle";
import { ReportToolbar } from "../../../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import { PeriodNavigator } from "../../../../../period";
import type { LeadFormLoadedViewModel } from "../../../../../report-sections";
import type { RecordVisibility } from "../../../../../report-sections/client";
import type { SlideDensity } from "../../../../../slides";
import { LeadReportAssistantLazy } from "../lazy/lead-report-assistant-lazy";
import {
  LEAD_TOOLBAR_CONTROLS_SLOT_CLASS,
  LEAD_TOOLBAR_PERIOD_CLUSTER_CLASS,
  LEAD_TOOLBAR_PERIOD_SLOT_CLASS,
  LEAD_TOOLBAR_ROW_CLASS,
} from "../lead-form-toolbar-layout/lead-form-toolbar-layout";
import { LeadReportViewModeToggle } from "../lead-form-toolbar-layout/lead-report-view-mode-toggle";
import { ToolbarTrailingSlot } from "../lead-report-header/lead-toolbar-trailing-slot";
import { RecordVisibilityToggle } from "../visibility/record-visibility-toggle";

type SlidesFullscreen = FullscreenHandle;
type LeadSubmittedAt = ComponentProps<typeof PeriodNavigator>["leadSubmittedAt"];

interface PeriodAndVisibilityProps {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly leadSubmittedAt: LeadSubmittedAt;
  readonly showArchivePeriods: boolean;
  readonly onShowArchivePeriodsChange: (next: boolean) => void;
  readonly toolbarVisibility: RecordVisibility;
  readonly onVisibilityChange: (next: RecordVisibility) => void;
  readonly targetReportId: string | null;
}

interface LeadFormToolbarControlsProps extends PeriodAndVisibilityProps {
  readonly isForeignSlidesDeck: boolean;
  readonly isSlidesMode: boolean;
  readonly density: SlideDensity;
  readonly onDensityChange: (density: SlideDensity) => void;
  readonly slidesFullscreen: SlidesFullscreen;
  readonly fullscreenToggleRef: RefObject<HTMLButtonElement | null>;
  readonly groupExpanded: boolean;
  readonly setGroupExpanded: (update: (prev: boolean) => boolean) => void;
}

interface LeadOverviewToolbarControlsProps extends PeriodAndVisibilityProps {
  readonly completion?: ReactNode;
  readonly fallbackPeriodLabel?: string | undefined;
}

export const canShowLeadReportAssistant = (role: Role | null | undefined): boolean =>
  role === "lead";

// The shared toolbar row stops wrapping at md, where the slides controls no
// longer fit beside the period cluster; this row keeps both clusters wrapping
// (and inside the card) until lg.
function ToolbarClusterRow({ children }: { readonly children: ReactNode }) {
  return <div className={LEAD_TOOLBAR_ROW_CLASS}>{children}</div>;
}

export function LeadFormToolbarControls({
  viewModel,
  leadSubmittedAt,
  showArchivePeriods,
  onShowArchivePeriodsChange,
  toolbarVisibility,
  onVisibilityChange,
  isForeignSlidesDeck,
  isSlidesMode,
  targetReportId,
  density,
  onDensityChange,
  slidesFullscreen,
  fullscreenToggleRef,
  groupExpanded,
  setGroupExpanded,
}: LeadFormToolbarControlsProps): JSX.Element {
  const { user } = useSession();

  return (
    <ReportToolbar
      sticky
      layoutKey="report-context-toolbar"
      contextControls={
        <ToolbarClusterRow>
          <div className={LEAD_TOOLBAR_PERIOD_SLOT_CLASS}>
            <ToolbarPeriodCluster
              explainLatest
              viewModel={viewModel}
              leadSubmittedAt={leadSubmittedAt}
              showArchivePeriods={showArchivePeriods}
              onShowArchivePeriodsChange={onShowArchivePeriodsChange}
            />
          </div>
          <div className={LEAD_TOOLBAR_CONTROLS_SLOT_CLASS}>
            {canShowLeadReportAssistant(user?.role) && <LeadReportAssistantLazy />}
            <ToolbarViewCluster
              toolbarVisibility={toolbarVisibility}
              onVisibilityChange={onVisibilityChange}
              isForeignSlidesDeck={isForeignSlidesDeck}
              isSlidesMode={isSlidesMode}
              targetReportId={targetReportId}
              desktopLabels
            />
            <ToolbarTrailingSlot
              isSlidesMode={isSlidesMode}
              density={density}
              onDensityChange={onDensityChange}
              slidesFullscreen={slidesFullscreen}
              fullscreenToggleRef={fullscreenToggleRef}
              groupExpanded={groupExpanded}
              setGroupExpanded={setGroupExpanded}
            />
          </div>
        </ToolbarClusterRow>
      }
    />
  );
}

export function LeadOverviewToolbarControls({
  completion,
  fallbackPeriodLabel,
  viewModel,
  leadSubmittedAt,
  showArchivePeriods,
  onShowArchivePeriodsChange,
  toolbarVisibility,
  onVisibilityChange,
  targetReportId,
}: LeadOverviewToolbarControlsProps): JSX.Element {
  const { user } = useSession();
  const t = useTranslations("leadHeader");
  const overviewHref = targetReportId
    ? `${LEAD_REPORT_ROUTE}/${encodeURIComponent(targetReportId)}`
    : LEAD_REPORT_ROUTE;

  return (
    <ReportToolbar
      sticky
      layoutKey="report-context-toolbar"
      contextControls={
        <ToolbarClusterRow>
          <div className={LEAD_TOOLBAR_PERIOD_SLOT_CLASS}>
            <ToolbarPeriodCluster
              explainLatest
              viewModel={viewModel}
              leadSubmittedAt={leadSubmittedAt}
              showArchivePeriods={showArchivePeriods}
              onShowArchivePeriodsChange={onShowArchivePeriodsChange}
              fallbackPeriodLabel={fallbackPeriodLabel}
            />
          </div>
          <div className={`${LEAD_TOOLBAR_CONTROLS_SLOT_CLASS} justify-end`}>
            {completion}
            <div className="hidden lg:block" data-testid="overview-view-mode-desktop">
              <LeadReportViewModeToggle
                mode="report"
                reportHref={overviewHref}
                slidesHref={`${overviewHref}?mode=slides`}
                desktopLabels
              />
            </div>
            <details className="relative">
              <summary className="inline-flex min-h-[var(--toolbar-control-h)] cursor-pointer items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-surface-empty)] px-3 text-compact font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] max-md:min-h-[var(--touch-target-min)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]">
                {t("toolbar.viewOptions")}
              </summary>
              <div className="absolute right-0 z-10 grid w-max max-w-[80vw] gap-2 rounded-md border bg-card p-3 shadow-lg">
                {canShowLeadReportAssistant(user?.role) && <LeadReportAssistantLazy />}
                <RecordVisibilityToggle
                  value={toolbarVisibility}
                  onChange={onVisibilityChange}
                  desktopLabels
                />
                <div className="lg:hidden" data-testid="overview-view-mode-mobile">
                  <LeadReportViewModeToggle
                    mode="report"
                    reportHref={overviewHref}
                    slidesHref={`${overviewHref}?mode=slides`}
                    desktopLabels
                  />
                </div>
              </div>
            </details>
          </div>
        </ToolbarClusterRow>
      }
    />
  );
}

interface ToolbarPeriodClusterProps {
  readonly explainLatest?: boolean;
  readonly viewModel: LeadFormLoadedViewModel;
  readonly leadSubmittedAt: LeadSubmittedAt;
  readonly showArchivePeriods: boolean;
  readonly onShowArchivePeriodsChange: (next: boolean) => void;
  readonly fallbackPeriodLabel?: string | undefined;
}

// Period navigation (and the show-archived filter) anchor the left; the view
// controls are pushed to the right by the spacer so "where you are" and "how
// you see it" read as two clusters. The row never wraps: the navigator's own
// basis-full would otherwise orphan the archive switch on a row of its own.
export function ToolbarPeriodCluster({
  explainLatest = false,
  viewModel,
  leadSubmittedAt,
  showArchivePeriods,
  onShowArchivePeriodsChange,
  fallbackPeriodLabel,
}: ToolbarPeriodClusterProps): JSX.Element {
  const archiveControl = viewModel.hasArchivedPeriods ? (
    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
      <Separator orientation="vertical" className="h-5 bg-[var(--color-border)]" />
      <ArchiveToggle checked={showArchivePeriods} onChange={onShowArchivePeriodsChange} />
    </span>
  ) : undefined;
  return (
    <div data-testid="toolbar-period-cluster" className={LEAD_TOOLBAR_PERIOD_CLUSTER_CLASS}>
      <div className="min-w-0 flex-1 md:flex-none">
        <PeriodNavigator
          explainLatest={explainLatest}
          periods={viewModel.visiblePeriods}
          showLeadSubmissionMarkers
          leadSubmittedAt={leadSubmittedAt}
          fallbackLabel={fallbackPeriodLabel}
          trailingControls={archiveControl}
        />
      </div>
    </div>
  );
}

interface ToolbarViewClusterProps {
  readonly toolbarVisibility: RecordVisibility;
  readonly onVisibilityChange: (next: RecordVisibility) => void;
  readonly isForeignSlidesDeck: boolean;
  readonly isSlidesMode: boolean;
  readonly targetReportId: string | null;
  readonly desktopLabels: boolean;
}

function ToolbarViewCluster({
  toolbarVisibility,
  onVisibilityChange,
  isForeignSlidesDeck,
  isSlidesMode,
  targetReportId,
  desktopLabels,
}: ToolbarViewClusterProps) {
  const reportHref = targetReportId
    ? `${LEAD_REPORT_ROUTE}/${encodeURIComponent(targetReportId)}`
    : LEAD_REPORT_ROUTE;
  return (
    <>
      {/* Always rendered so trailing controls never shift between modes. */}
      <RecordVisibilityToggle
        value={toolbarVisibility}
        onChange={onVisibilityChange}
        disabled={isForeignSlidesDeck}
        desktopLabels={desktopLabels}
      />
      <LeadReportViewModeToggle
        mode={isSlidesMode ? "slides" : "report"}
        reportHref={reportHref}
        slidesHref={targetReportId ? `${reportHref}?mode=slides` : LEAD_REPORT_ROUTE}
        desktopLabels={desktopLabels}
      />
    </>
  );
}
