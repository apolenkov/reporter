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
import {
  type SlideDensity,
  SlideDensityControl,
  SlideFullscreenButton,
} from "../../../../../slides";
import { LeadReportAssistant } from "../../../lead-report-assistant";
import {
  LEAD_TOOLBAR_CONTROLS_SLOT_CLASS,
  LEAD_TOOLBAR_PERIOD_CLUSTER_CLASS,
  LEAD_TOOLBAR_PERIOD_SLOT_CLASS,
  LEAD_TOOLBAR_ROW_CLASS,
} from "../lead-form-toolbar-layout/lead-form-toolbar-layout";
import { LeadReportViewModeToggle } from "../lead-form-toolbar-layout/lead-report-view-mode-toggle";
import { RecordVisibilityToggle } from "../visibility/record-visibility-toggle";
import { CollapseIcon } from "./lead-form-icons";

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
              viewModel={viewModel}
              leadSubmittedAt={leadSubmittedAt}
              showArchivePeriods={showArchivePeriods}
              onShowArchivePeriodsChange={onShowArchivePeriodsChange}
            />
          </div>
          <div className={LEAD_TOOLBAR_CONTROLS_SLOT_CLASS}>
            {canShowLeadReportAssistant(user?.role) && <LeadReportAssistant />}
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
          {completion}
          <details className="relative">
            <summary className="flex min-h-11 cursor-pointer items-center rounded-md border border-border px-3 text-sm font-semibold focus-visible:ring-2">
              {t("toolbar.viewOptions")}
            </summary>
            <div className="absolute right-0 z-10 grid w-max max-w-[80vw] gap-2 rounded-md border bg-card p-3 shadow-lg">
              {canShowLeadReportAssistant(user?.role) && <LeadReportAssistant />}
              <RecordVisibilityToggle
                value={toolbarVisibility}
                onChange={onVisibilityChange}
                desktopLabels
              />
              <LeadReportViewModeToggle
                mode="report"
                reportHref={overviewHref}
                slidesHref={`${overviewHref}?mode=slides`}
                desktopLabels
              />
            </div>
          </details>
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
  return (
    <div data-testid="toolbar-period-cluster" className={LEAD_TOOLBAR_PERIOD_CLUSTER_CLASS}>
      <div className="min-w-0 flex-1 md:flex-none">
        <PeriodNavigator
          explainLatest={explainLatest}
          periods={viewModel.visiblePeriods}
          showLeadSubmissionMarkers
          leadSubmittedAt={leadSubmittedAt}
          fallbackLabel={fallbackPeriodLabel}
        />
      </div>
      {viewModel.hasArchivedPeriods && (
        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          <Separator orientation="vertical" className="h-5 bg-[var(--color-border)]" />
          <ArchiveToggle checked={showArchivePeriods} onChange={onShowArchivePeriodsChange} />
        </span>
      )}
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

interface ToolbarTrailingSlotProps {
  readonly isSlidesMode: boolean;
  readonly density: SlideDensity;
  readonly onDensityChange: (density: SlideDensity) => void;
  readonly slidesFullscreen: SlidesFullscreen;
  readonly fullscreenToggleRef: RefObject<HTMLButtonElement | null>;
  readonly groupExpanded: boolean;
  readonly setGroupExpanded: (update: (prev: boolean) => boolean) => void;
}

// The trailing cluster keeps density beside fullscreen in slides mode. In edit
// mode it holds collapse/expand-all: the slot stays reserved so adding or
// removing records in-session never shifts the row.
function ToolbarTrailingSlot({
  isSlidesMode,
  density,
  onDensityChange,
  slidesFullscreen,
  fullscreenToggleRef,
  groupExpanded,
  setGroupExpanded,
}: ToolbarTrailingSlotProps) {
  const t = useTranslations("leadHeader");
  if (isSlidesMode) {
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <SlideDensityControl value={density} onChange={onDensityChange} />
        <SlideFullscreenButton
          isFullscreen={slidesFullscreen.isFullscreen}
          onToggle={slidesFullscreen.toggle}
          buttonRef={fullscreenToggleRef}
        />
      </div>
    );
  }

  const collapseAllLabel = groupExpanded ? t("toolbar.collapseAll") : t("toolbar.expandAll");

  return (
    <button
      type="button"
      className="btn-press inline-flex h-[var(--toolbar-control-h)] w-[var(--toolbar-control-h)] max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent text-[var(--color-foreground)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)]"
      onClick={() => setGroupExpanded((prev) => !prev)}
      aria-label={collapseAllLabel}
      title={collapseAllLabel}
    >
      <CollapseIcon />
    </button>
  );
}
