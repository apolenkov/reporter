"use client";

import { usePathname, useRouter } from "next/navigation";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../../i18n/provider";
import { leadSlideParams } from "../../../../../shared/lib/navigation/canonical-lead-report-path";
import { useIsOnline } from "../../../../../shared/lib/query/use-is-online";
import { leadPeriodLabel } from "../../../../report-sections";
import { overviewSaveStatus } from "../chrome/autosave-state-copy";
import { LeadCompletionActions } from "../chrome/lead-completion-actions";
import {
  SubmittedSectionAction,
  submittedSectionActionVisible,
} from "../chrome/lead-form-dialogs/lead-form-header-actions";
import type { LeadFormLoadedProps } from "../shell/lead-form-loaded-inputs/lead-form-loaded";
import type { CompletionPresentation } from "../shell/presentation/use-completion-presentation";
import { useWeekQuery } from "./header/lead-week-actions";
import { LeadWeekPageHeader } from "./header/lead-week-page-header";

function useSlidesSaveStatus(view: LeadFormLoadedProps): string | undefined {
  const online = useIsOnline();
  const locale = useAppLocale();
  const autosaveState = view.viewModel.isReadOnly ? null : view.autosave.state;
  return overviewSaveStatus(
    { outcomePending: false, unsavedCount: 0, autosaveState, online },
    locale,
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

function SlidesDraftAction({ completion }: Pick<SlidesPrimaryProps, "completion">) {
  const t = useTranslations("leadHeader");
  const router = useRouter();
  const path = usePathname();
  const query = useWeekQuery();
  const { readiness, completionActions } = completion;
  const review = !readiness.submitPending && readiness.blockingIssues.length > 0;
  const openReview = () => {
    const next = leadSlideParams(query);
    next.set("step", "preview");
    router.push(`${path}?${next.toString()}`);
  };
  return (
    <LeadCompletionActions
      {...completionActions}
      label={t("header.completionActionsLabel")}
      submitDisabled={!review && completionActions.submitDisabled}
      onSubmit={review ? openReview : completionActions.onSubmit}
      review={review}
    />
  );
}

function SlidesPrimary({ view, completion }: SlidesPrimaryProps): JSX.Element {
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
      {canEditDraft ? <SlidesDraftAction completion={completion} /> : null}
    </>
  );
}

export function LeadSlidesPageTop({ view, completion }: SlidesPrimaryProps): JSX.Element {
  const saveStatus = useSlidesSaveStatus(view);
  const fallbackPeriodLabel = leadPeriodLabel(
    view.viewModel,
    view.data.byPeriodData?.section.reportId,
  );
  return (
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
  );
}
