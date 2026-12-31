"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type JSX, type RefObject, type SyntheticEvent, useRef, useState } from "react";

import {
  type FullscreenHandle,
  useFullscreen,
} from "../../../../../../shared/hooks/browser/use-fullscreen";
import { SdlcTooltipProvider } from "../../../../../../shared/ui/feedback/sdlc-tooltip";
import {
  type SlideAddress,
  useReportShellUrlState,
} from "../../../../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import type { LeadFormLoadedViewModel, LeadSubmitReadiness } from "../../../../../report-sections";
import { leadPeriodLabel } from "../../../../../report-sections";
import type { AutosaveSnapshot } from "../../../../../report-sections/client";
import { LeadSlidesClient } from "../../../../../slides";
import { LeadFormDialogsLazy } from "../../chrome/lazy/lead-form-dialogs-lazy";
import type {
  LeadFormDialogsQuickAdd,
  LeadFormDialogsWriteActions,
} from "../../chrome/lead-form-dialogs/lead-form-dialogs";
import {
  LeadFormEditSections,
  type LeadFormEditSectionsActions,
} from "../../chrome/lead-form-dialogs/lead-form-edit-sections";
import {
  LeadFormHeaderActions,
  type LeadFormHeaderWriteActions,
} from "../../chrome/lead-form-dialogs/lead-form-header-actions";
import { LeadFormPastPeriodBanner } from "../../chrome/lead-form-dialogs/lead-form-past-period-banner";
import { LeadFormToolbarControls } from "../../chrome/lead-form-dialogs/lead-form-toolbar-controls";
import { LeadSubmitReadinessSummary } from "../../chrome/lead-form-toolbar-layout/lead-submit-readiness-summary";
import type { QuickAddKind } from "../../chrome/overview-completion-focus/quick-add-button";
import { useSaveFailureNotice } from "../../chrome/overview-completion-focus/use-save-failure-notice";
import { WeekActionScope, WeekSlideQuery } from "../../week-page/header/lead-week-actions";
import { LeadSlidesPageTop } from "../../week-page/lead-slides-page-top";
import {
  type CompletionPresentation,
  useCompletionPresentation,
} from "../presentation/use-completion-presentation";
import type { LeadFormLoadedData } from "./lead-form-loaded-inputs";

type LeadFormLoadedActions = LeadFormEditSectionsActions &
  LeadFormDialogsQuickAdd & {
    readonly onQuickAdd: (kind: QuickAddKind) => void;
  };
type LeadFormLoadedWriteActions = LeadFormHeaderWriteActions &
  LeadFormDialogsWriteActions & { readonly handleSubmit: () => void };

export type { LeadFormLoadedData };

export interface LeadFormLoadedProps {
  readonly data: LeadFormLoadedData;
  readonly viewModel: LeadFormLoadedViewModel;
  readonly draftSection: ReportSectionReadModel;
  readonly autosave: AutosaveSnapshot;
  readonly submitReadiness: LeadSubmitReadiness;
  readonly draftActions: LeadFormLoadedActions;
  readonly writeActions: LeadFormLoadedWriteActions;
  readonly isSlidesMode: boolean;
  readonly isSubmitted: boolean;
  readonly pinnedReportId?: string | undefined;
  readonly showArchivePeriods: boolean;
  readonly onShowArchivePeriodsChange: (next: boolean) => void;
  readonly unsetOwnStageCount: number;
  // Lets the host keep an open Slides editor mounted after Slides mode is left.
  readonly onSlidesEditorOpenChange?: ((open: boolean) => void) | undefined;
  // The host already shows a stale-data notice above the form.
  readonly hasStaleNotice?: boolean;
}

interface LoadedPresentation {
  readonly groupExpanded: boolean;
  readonly setGroupExpanded: (update: (previous: boolean) => boolean) => void;
  readonly deckRef: RefObject<HTMLDivElement | null>;
  readonly fullscreenToggleRef: RefObject<HTMLButtonElement | null>;
  readonly slidesFullscreen: FullscreenHandle;
}

interface LoadedPartProps {
  readonly props: LeadFormLoadedProps;
  readonly presentation: LoadedPresentation;
  readonly completion: CompletionPresentation;
}

function LoadedHeader({ props, completion }: Omit<LoadedPartProps, "presentation">) {
  const { viewModel, writeActions } = props;
  const periodLabel = leadPeriodLabel(viewModel, props.draftSection.reportId);
  return (
    <LeadFormHeaderActions
      viewModel={viewModel}
      writeActions={writeActions}
      periodLabel={periodLabel}
      completionActions={completion.completionActions}
      isSubmitted={props.isSubmitted}
    />
  );
}

function LoadedToolbar({
  props,
  presentation,
  submittedAt,
}: Omit<LoadedPartProps, "completion"> & { readonly submittedAt: Date | null }) {
  const { data, viewModel } = props;
  return (
    <LeadFormToolbarControls
      viewModel={viewModel}
      leadSubmittedAt={submittedAt}
      showArchivePeriods={props.showArchivePeriods}
      onShowArchivePeriodsChange={props.onShowArchivePeriodsChange}
      toolbarVisibility={data.toolbarVisibility}
      onVisibilityChange={data.onRecordVisibilityChange}
      targetReportId={data.targetReportId}
      groupExpanded={presentation.groupExpanded}
      setGroupExpanded={presentation.setGroupExpanded}
    />
  );
}

// An empty id counts as absent, so this cannot be a nullish chain.
function slidesReportId(targetReportId: string | null, pinnedReportId: string | undefined) {
  if (targetReportId) return targetReportId;
  if (pinnedReportId) return pinnedReportId;
  return null;
}

function LoadedSlides({
  props,
  presentation,
  slide,
}: Omit<LoadedPartProps, "completion"> & { readonly slide: SlideAddress | undefined }) {
  const { data } = props;
  return (
    <LeadSlidesClient
      slide={slide}
      initialReportId={slidesReportId(data.targetReportId, props.pinnedReportId)}
      foreignContent={data.foreignContent}
      foreignContentPending={data.foreignContentPending}
      deckRef={presentation.deckRef}
      fullscreenToggleRef={presentation.fullscreenToggleRef}
      isFullscreen={presentation.slidesFullscreen.isFullscreen}
      onToggle={presentation.slidesFullscreen.toggle}
      visibilityMode={data.toolbarVisibility}
      visibilityHydrated={data.visibilityHydrated}
      onEditorOpenChange={props.onSlidesEditorOpenChange}
      hideStaleNotice={props.hasStaleNotice}
    />
  );
}

type LoadedContentProps = LoadedPartProps & { readonly serverSection: ReportSectionReadModel };

function LoadedSections({ props, presentation, completion, serverSection }: LoadedContentProps) {
  const { data, viewModel, draftActions } = props;
  return (
    <>
      <LeadFormEditSections
        viewModel={viewModel}
        actions={draftActions}
        draftSection={props.draftSection}
        serverSection={serverSection}
        groupExpanded={presentation.groupExpanded}
        unifiedView={data.unifiedView}
        recordVisibility={data.recordVisibility}
        visibilityHydrated={data.visibilityHydrated}
        crossAuthorEntries={data.crossAuthors}
      />
      {completion.showCompletionSurface && (
        <LeadSubmitReadinessSummary
          readiness={completion.readiness}
          onSubmit={props.writeActions.handleSubmit}
        />
      )}
    </>
  );
}

function LoadedPastPeriodBanner({ props }: { readonly props: LeadFormLoadedProps }): JSX.Element {
  return (
    <LeadFormPastPeriodBanner
      pinnedReportId={props.pinnedReportId}
      activeReportId={props.data.activeReportId}
    />
  );
}

function LoadedEditContent({
  props,
  presentation,
  completion,
  serverSection,
}: LoadedContentProps): JSX.Element {
  return (
    <>
      <LoadedHeader props={props} completion={completion} />
      <LoadedToolbar
        props={props}
        presentation={presentation}
        submittedAt={serverSection.submittedAt ?? null}
      />
      <LoadedPastPeriodBanner props={props} />
      <LoadedSections
        props={props}
        presentation={presentation}
        completion={completion}
        serverSection={serverSection}
      />
    </>
  );
}

const SLIDE_STRIP_PARAMS: readonly string[] = [];

function LoadedSlidesContent({ props, presentation, completion }: LoadedPartProps): JSX.Element {
  const { slide, buildQuery } = useReportShellUrlState({ stripParams: SLIDE_STRIP_PARAMS });
  return (
    <div className="lead-slides-page space-y-5">
      <WeekActionScope>
        <WeekSlideQuery value={new URLSearchParams(buildQuery({}))}>
          <LeadSlidesPageTop view={props} completion={completion} />
        </WeekSlideQuery>
        <LoadedPastPeriodBanner props={props} />
        <LoadedSlides props={props} presentation={presentation} slide={slide} />
      </WeekActionScope>
    </div>
  );
}

// C4872: Enter in a field must not submit natively and reload the page
// with the unsaved draft; submission goes through the completion actions.
function keepDraft(event: SyntheticEvent<HTMLFormElement>): void {
  event.preventDefault();
}

function LoadedForm({
  props,
  presentation,
  completion,
  serverSection,
}: LoadedContentProps): JSX.Element {
  return (
    <form
      className="space-y-5"
      onSubmit={keepDraft}
      data-testid="lead-report-form"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      {props.isSlidesMode ? (
        <LoadedSlidesContent props={props} presentation={presentation} completion={completion} />
      ) : (
        <LoadedEditContent
          props={props}
          presentation={presentation}
          completion={completion}
          serverSection={serverSection}
        />
      )}
    </form>
  );
}

function useLoadedPresentation(isSlidesMode: boolean): LoadedPresentation {
  const deckRef = useRef<HTMLDivElement>(null);
  const fullscreenToggleRef = useRef<HTMLButtonElement>(null);
  const [groupExpanded, setGroupExpanded] = useState(true);
  const slidesFullscreen = useFullscreen(deckRef, {
    focusOnExitRef: fullscreenToggleRef,
    enabled: isSlidesMode,
  });
  return {
    groupExpanded,
    setGroupExpanded,
    deckRef,
    fullscreenToggleRef,
    slidesFullscreen,
  };
}

function useLoadedCompletion(props: LeadFormLoadedProps): CompletionPresentation {
  const completion = useCompletionPresentation({
    autosave: props.autosave,
    handleSubmit: props.writeActions.handleSubmit,
    readiness: props.submitReadiness,
    isSlidesMode: props.isSlidesMode,
    isReadOnly: props.viewModel.isReadOnly,
  });
  useSaveFailureNotice(props.autosave, completion.showCompletionSurface);
  return completion;
}

export function LeadFormLoaded(props: LeadFormLoadedProps): JSX.Element | null {
  const presentation = useLoadedPresentation(props.isSlidesMode);
  const completion = useLoadedCompletion(props);
  const byPeriod = props.data.byPeriodData;
  if (!byPeriod) return null;

  return (
    <SdlcTooltipProvider>
      <LoadedForm
        props={props}
        presentation={presentation}
        completion={completion}
        serverSection={byPeriod.section}
      />
      <LeadFormDialogsLazy
        viewModel={props.viewModel}
        quickAdd={props.draftActions}
        writeActions={props.writeActions}
        unsetOwnStageCount={props.unsetOwnStageCount}
        promotions={props.submitReadiness.willAutoPromote}
        draftSection={props.draftSection}
        isSlidesMode={props.isSlidesMode}
      />
    </SdlcTooltipProvider>
  );
}
