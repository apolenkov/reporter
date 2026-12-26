"use client";

import { useSearchParams } from "next/navigation";
import type { JSX } from "react";

import { SdlcTooltipProvider } from "../../../../../../../shared/ui/feedback/sdlc-tooltip";
import { StickyWeekTabsProvider } from "../../../../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import { countPendingPlans, type projectStatusOverview } from "../../../../../../report-sections";
import { LeadFormDialogsLazy } from "../../../chrome/lazy/lead-form-dialogs-lazy";
import { LeadCompletionLayout } from "../../../chrome/lead-completion-layout";
import {
  LeadOverviewDetails,
  OverviewReadiness,
} from "../../lead-form-unfinished-save/lead-overview-details";
import { OverviewPlacementConfirmation } from "../../overview-placement-confirmation/overview-placement-confirmation";
export { buildStatusOverviewDetailsHref } from "./lead-status-overview-content-helpers";
import { GuidedWeeklyShell } from "../../guided-weekly-flow/guided-weekly-shell";
import { OverviewGrid } from "../../lead-form-unfinished-save/lead-overview-grid";
import { OpenWorkRegister } from "../../lead-status-overview-2/open-work-register/open-work-register";
import { openWorkOutsideTimeline } from "../../lead-status-overview-2/open-work-register/open-work-register-model";
import { useLandingEntryFocus } from "../../retained-record-copy-form/use-landing-entry-focus";
import {
  type AvailableEditor,
  type OverviewControllerResult,
  type ReadyEditor,
  useOverviewController,
} from "../../use-open-work-register/use-overview-controller";
import { buildStatusOverviewDetailsHref } from "./lead-status-overview-content-helpers";
import { ReadyOverviewHeader } from "./lead-status-overview-header";
import { OverviewStatusBanners } from "./lead-status-overview-notices";
import { UnassignedWeekState } from "./lead-status-overview-unassigned";

function OverviewDialogs({ editor }: { readonly editor: ReadyEditor | null }) {
  if (!editor) return null;
  return (
    <LeadFormDialogsLazy
      viewModel={editor.view.viewModel}
      quickAdd={editor.view.draftActions}
      writeActions={editor.view.writeActions}
      unsetOwnStageCount={editor.view.unsetOwnStageCount}
      promotions={editor.view.submitReadiness.willAutoPromote}
      draftSection={editor.view.draftSection}
      isSlidesMode={false}
    />
  );
}

function OverviewOverlays({
  placement,
  editor,
}: {
  readonly placement: OverviewControllerResult["verdict"]["placement"];
  readonly editor: ReadyEditor | null;
}) {
  return (
    <>
      <OverviewPlacementConfirmation week={placement.week} choose={placement.choose} />
      <OverviewDialogs editor={editor} />
    </>
  );
}

function useOverviewDetailsHref(readyEditor: ReadyEditor | null, targetReportId: string) {
  const searchParams = useSearchParams();
  // Inline details need no duplicate jump link; retain the unavailable-editor route.
  return readyEditor ? undefined : buildStatusOverviewDetailsHref(targetReportId, searchParams);
}

function OverviewOpenWork({ controller }: { readonly controller: OverviewControllerResult }) {
  return (
    <OpenWorkRegister
      query={{
        ...controller.openWork,
        openItems: openWorkOutsideTimeline(
          controller.openWork.openItems,
          controller.model.units.flatMap((unit) => unit.columns.priorCommitments.items),
        ),
      }}
      actionsDisabled={controller.openWorkBlocker !== null}
      disabledReason={controller.openWorkBlocker}
      onOpen={controller.plan.openWork}
    />
  );
}

function OverviewWriteBody({
  controller,
  guidedActive,
  detailsHref,
}: {
  readonly controller: OverviewControllerResult;
  readonly guidedActive: boolean;
  readonly detailsHref: string | undefined;
}) {
  return (
    <>
      <OverviewGrid
        {...controller}
        hidePreviousColumn={guidedActive}
        hideStepsList={guidedActive}
        onPasteLines={controller.guided.pasteLines}
        pasteStatusByKey={controller.guided.pasteStatusByKey}
        keptNextStableIds={controller.guided.keptNextStableIds}
        detailsHref={detailsHref}
      />
      <OverviewOpenWork controller={controller} />
      <LeadOverviewDetails editor={controller.readyEditor} pendingInput={controller.pendingInput} />
    </>
  );
}

// Review carries its own readiness summary.
function ReadinessBelowCards({
  controller,
  hasUnansweredPlans,
}: {
  readonly controller: OverviewControllerResult;
  readonly hasUnansweredPlans: boolean;
}) {
  if (controller.canEdit && controller.guided.step === "preview") return null;
  return (
    <OverviewReadiness
      hasUnansweredPlans={hasUnansweredPlans}
      readiness={controller.readiness}
      editor={controller.readyEditor}
      pendingInput={controller.pendingInput}
    />
  );
}

function OverviewPageHeader({ controller }: { readonly controller: OverviewControllerResult }) {
  const { readyEditor, model, guided } = controller;
  if (!readyEditor) return null;
  return (
    <ReadyOverviewHeader
      editor={readyEditor}
      emptySet={model.units.length === 0}
      pendingInput={controller.pendingInput}
      completionActions={controller.completion.completionActions}
      saveStatus={controller.saveStatus}
      blockers={controller.readiness.blockingIssues.length}
      latestUndo={controller.latestUndo}
      fallbackPeriodLabel={model.periods.currentWeek}
      guidedStep={controller.canEdit ? guided.step : undefined}
      onOpenPreview={() => {
        guided.setStep("preview");
      }}
    />
  );
}

interface OverviewGuidedProps {
  readonly controller: OverviewControllerResult;
  readonly detailsHref: string | undefined;
  readonly hasUnansweredPlans: boolean;
}

function OverviewGuided(props: OverviewGuidedProps) {
  const { controller, detailsHref, hasUnansweredPlans } = props;
  const { model, plan, verdict, guided, canEdit: guidedActive } = controller;
  return (
    <GuidedWeeklyShell
      active={guidedActive}
      guided={guided}
      model={model}
      readiness={controller.readiness}
      hasUnansweredPlans={hasUnansweredPlans}
      pendingInput={controller.pendingInput}
      canStartAction={controller.canStartAction}
      submitDisabled={controller.completion.completionActions.submitDisabled}
      onVerdict={verdict.onVerdict}
      onOpenWork={plan.openWork}
      onClarifyRecord={controller.dialog.editRecord}
      onRequestSubmit={controller.completion.completionActions.onSubmit}
      openWork={controller.openWork}
      writeBody={
        <OverviewWriteBody
          controller={controller}
          guidedActive={guidedActive}
          detailsHref={detailsHref}
        />
      }
    />
  );
}

interface LeadStatusOverviewContentProps {
  readonly targetReportId: string;
  readonly output: Parameters<typeof projectStatusOverview>[0];
  readonly editor: AvailableEditor;
  readonly refreshError: boolean;
  readonly onRefresh: () => void;
}

type OverviewPageProps = Omit<LeadStatusOverviewContentProps, "targetReportId" | "output"> & {
  readonly controller: OverviewControllerResult;
  readonly detailsHref: string | undefined;
};

// An editable week with nothing assigned teaches nothing: neither the empty
// editor, nor the save status, nor the readiness noise. The page is just the
// next step and the way to the history.
function unassignedWeek(controller: OverviewControllerResult): boolean {
  return controller.canEdit && controller.model.units.length === 0;
}

function OverviewPage(props: OverviewPageProps) {
  const { controller, detailsHref } = props;
  const hasUnansweredPlans = countPendingPlans(controller.lineage) > 0;
  // Nothing to teach, but the banners stay: a failed refresh is worth saying, and
  // text typed before the last assignment was removed must remain on screen.
  if (unassignedWeek(controller))
    return (
      <>
        <OverviewStatusBanners {...props} />
        <UnassignedWeekState />
      </>
    );
  return (
    <div
      className="min-w-0 space-y-3 pb-6 md:pb-0"
      data-testid="lead-status-overview-page"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <OverviewPageHeader controller={controller} />
      <OverviewStatusBanners {...props} />
      <OverviewGuided
        controller={controller}
        detailsHref={detailsHref}
        hasUnansweredPlans={hasUnansweredPlans}
      />
      <ReadinessBelowCards controller={controller} hasUnansweredPlans={hasUnansweredPlans} />
    </div>
  );
}

export function LeadStatusOverviewContent({
  targetReportId,
  output,
  editor,
  refreshError,
  onRefresh,
}: LeadStatusOverviewContentProps): JSX.Element {
  const initialStep = useSearchParams().get("step") === "preview" ? "preview" : undefined;
  const controller = useOverviewController({ targetReportId, output, editor, initialStep });
  const { readyEditor, verdict, guided } = controller;
  const detailsHref = useOverviewDetailsHref(readyEditor, targetReportId);
  useLandingEntryFocus(readyEditor !== null && (!controller.canEdit || guided.step === "write"));
  return (
    <SdlcTooltipProvider>
      <StickyWeekTabsProvider>
        <LeadCompletionLayout>
          <OverviewPage
            controller={controller}
            editor={editor}
            refreshError={refreshError}
            onRefresh={onRefresh}
            detailsHref={detailsHref}
          />
        </LeadCompletionLayout>
        <OverviewOverlays placement={verdict.placement} editor={readyEditor} />
      </StickyWeekTabsProvider>
    </SdlcTooltipProvider>
  );
}
