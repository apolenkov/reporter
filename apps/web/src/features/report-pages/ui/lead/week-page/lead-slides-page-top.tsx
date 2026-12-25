"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX, ReactNode } from "react";

import { useAppLocale, useTranslations } from "../../../../../i18n/provider";
import { useIsOnline } from "../../../../../shared/lib/query/use-is-online";
import { LEAD_REPORT_ROUTE } from "../../../../../shared/ui/navigation/nav-links/nav-links";
import { leadPeriodLabel } from "../../../../report-sections";
import { ReportPageTabLink, tabClass } from "../../report-page/report-page-tabs";
import { overviewSaveStatus } from "../chrome/autosave-state-copy";
import { LeadCompletionActions } from "../chrome/lead-completion-actions";
import {
  SubmittedSectionAction,
  submittedSectionActionVisible,
} from "../chrome/lead-form-dialogs/lead-form-header-actions";
import type { LeadFormLoadedProps } from "../shell/lead-form-loaded-inputs/lead-form-loaded";
import type { CompletionPresentation } from "../shell/presentation/use-completion-presentation";
import { LeadWeekPageHeader } from "./header/lead-week-page-header";

const VISIBILITY_OPTIONS = [
  { value: "mine", labelKey: "toolbar.mineOnly" },
  { value: "everyone", labelKey: "toolbar.everyone" },
] as const;

function useSlidesSaveStatus(view: LeadFormLoadedProps): string | undefined {
  const online = useIsOnline();
  const locale = useAppLocale();
  const autosaveState = view.viewModel.isReadOnly ? null : view.autosave.state;
  return overviewSaveStatus(
    { outcomePending: false, unsavedCount: 0, autosaveState, online },
    locale,
  );
}

function reportHref(targetReportId: string | null): string {
  return targetReportId
    ? `${LEAD_REPORT_ROUTE}/${encodeURIComponent(targetReportId)}`
    : LEAD_REPORT_ROUTE;
}

function VisibilityTabs({ view }: { readonly view: LeadFormLoadedProps }): JSX.Element {
  const t = useTranslations("leadHeader");
  const { toolbarVisibility, onRecordVisibilityChange, isForeignSlidesDeck } = view.data;
  return (
    <div role="group" aria-label={t("toolbar.visibility")} className="flex gap-6">
      {VISIBILITY_OPTIONS.map((option) => {
        const active = toolbarVisibility === option.value;
        return (
          <Button
            key={option.value}
            type="button"
            variant="bare"
            disabled={isForeignSlidesDeck}
            aria-pressed={active}
            className={tabClass(active)}
            onClick={() => {
              onRecordVisibilityChange(option.value);
            }}
          >
            {t(option.labelKey)}
          </Button>
        );
      })}
    </div>
  );
}

function ViewTabs({
  reportHref,
  slidesHref,
}: {
  readonly reportHref: string;
  readonly slidesHref: string;
}): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <div role="group" aria-label={t("toolbar.viewMode")} className="flex gap-6">
      <ReportPageTabLink href={reportHref} active={false}>
        {t("toolbar.report")}
      </ReportPageTabLink>
      <ReportPageTabLink href={slidesHref} active>
        {t("toolbar.slides")}
      </ReportPageTabLink>
    </div>
  );
}

function SlidesControlsLine({
  view,
  fullscreen,
}: {
  readonly view: LeadFormLoadedProps;
  readonly fullscreen: ReactNode;
}): JSX.Element {
  const base = reportHref(view.data.targetReportId);
  return (
    <div
      data-testid="slides-view-tabs"
      data-print-hide="true"
      data-layout-key="report-context-toolbar"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1"
    >
      <VisibilityTabs view={view} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <ViewTabs reportHref={base} slidesHref={`${base}?mode=slides`} />
        <div className="[&_button]:min-h-[var(--touch-target-min)] [&_button]:px-0">
          {fullscreen}
        </div>
      </div>
    </div>
  );
}

interface SlidesPrimaryProps {
  readonly view: LeadFormLoadedProps;
  readonly completion: CompletionPresentation;
}

/** True when SlidesPrimary paints any control; a phone bar with none hides itself. */
function slidesPrimaryVisible(view: LeadFormLoadedProps): boolean {
  const { viewModel, data, isSubmitted } = view;
  const foreign = data.isForeignSlidesDeck;
  if (!viewModel.isReadOnly && !foreign) return true;
  return (
    isSubmitted &&
    !foreign &&
    submittedSectionActionVisible({
      authorRole: viewModel.currentUser.authorRole,
      canRequestReopen: viewModel.canRequestReopen,
      hasPendingReopen: viewModel.hasPendingReopen,
    })
  );
}

function SlidesPrimary({ view, completion }: SlidesPrimaryProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const { viewModel, data, isSubmitted, writeActions } = view;
  const foreign = data.isForeignSlidesDeck;
  const canEditDraft = !viewModel.isReadOnly && !foreign;
  const canReopen = isSubmitted && !foreign;
  return (
    <>
      {canReopen ? (
        <SubmittedSectionAction
          authorRole={viewModel.currentUser.authorRole}
          canRequestReopen={viewModel.canRequestReopen}
          hasPendingReopen={viewModel.hasPendingReopen}
          writeActions={writeActions}
        />
      ) : null}
      {canEditDraft ? (
        <LeadCompletionActions
          {...completion.completionActions}
          label={t("header.completionActionsLabel")}
        />
      ) : null}
    </>
  );
}

export interface LeadSlidesPageTopProps {
  readonly view: LeadFormLoadedProps;
  readonly completion: CompletionPresentation;
  readonly fullscreen: ReactNode;
}

/** The quiet week header, its state line, and the slides controls line. */
export function LeadSlidesPageTop({
  view,
  completion,
  fullscreen,
}: LeadSlidesPageTopProps): JSX.Element {
  const saveStatus = useSlidesSaveStatus(view);
  const fallbackPeriodLabel = leadPeriodLabel(
    view.viewModel,
    view.data.byPeriodData?.section.reportId,
  );
  return (
    <>
      <LeadWeekPageHeader
        view={view}
        pendingInput={false}
        saveStatus={saveStatus}
        fallbackPeriodLabel={fallbackPeriodLabel}
        showPasteHint={false}
        undo={null}
        retry={null}
        primary={
          slidesPrimaryVisible(view) ? <SlidesPrimary view={view} completion={completion} /> : null
        }
        slidesMode
      />
      <SlidesControlsLine view={view} fullscreen={fullscreen} />
    </>
  );
}
