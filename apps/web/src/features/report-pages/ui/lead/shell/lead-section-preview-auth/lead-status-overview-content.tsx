"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { useSearchParams } from "next/navigation";
import type { JSX, ReactNode, RefObject } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { SdlcTooltipProvider } from "../../../../../../shared/ui/feedback/sdlc-tooltip";
import { StickyWeekTabsProvider } from "../../../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import {
  countPendingPlans,
  type projectStatusOverview,
  UnsavedEditsPanel,
} from "../../../../../report-sections";
import { LeadCompletionLayout } from "../../chrome/lead-completion-layout";
import { LeadFormDialogs } from "../../chrome/lead-form-dialogs/lead-form-dialogs";
import { EditorAvailabilityNotice } from "../lead-editor-availability-notice";
import {
  LeadOverviewDetails,
  OverviewReadiness,
} from "../lead-form-unfinished-save/lead-overview-details";
import { OverviewPlacementConfirmation } from "../overview-placement-confirmation/overview-placement-confirmation";
export { buildStatusOverviewDetailsHref } from "./lead-status-overview-content-helpers";
import { GuidedWeeklyShell } from "../guided-weekly-flow/guided-weekly-shell";
import { OverviewGrid } from "../lead-form-unfinished-save/lead-overview-grid";
import { OpenWorkRegister } from "../lead-status-overview-2/open-work-register";
import { openWorkOutsideTimeline } from "../lead-status-overview-2/open-work-register-model";
import { OverviewItemDialogSurface } from "../overview-input-provider/overview-item-dialog-surface";
import { RetainedRecordCopyRequest } from "../retained-record-copy-form/retained-record-copy-request";
import { useLandingEntryFocus } from "../retained-record-copy-form/use-landing-entry-focus";
import {
  type AvailableEditor,
  type OverviewControllerResult,
  type ReadyEditor,
  useOverviewController,
} from "../use-open-work-register/use-overview-controller";
import { buildStatusOverviewDetailsHref } from "./lead-status-overview-content-helpers";
import { ReadyOverviewHeader } from "./lead-status-overview-header";
import {
  OverviewInputRecovery,
  type OverviewItemDialogState,
} from "./lead-status-overview-item-editor";

interface OverviewDialogSlice {
  readonly dialog: OverviewItemDialogState | null;
  readonly recoveryReason: string | null;
  readonly close: () => void;
  readonly dismissDetails: () => void;
  readonly restoreDetailsFocus: () => void;
  readonly requestCloseRef: RefObject<(() => void) | null>;
}
function OverviewRefreshWarning({
  failed,
  onRetry,
}: {
  readonly failed: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("leadHeader");
  if (!failed) return null;
  return (
    <div
      role="alert"
      className="space-y-2 border-l-2 border-[var(--color-status-at-risk-border)] pl-3 text-sm"
    >
      <p>{t("page.refreshWarning")}</p>
      <Button variant="link" size="sm" type="button" onClick={onRetry}>
        {t("page.retryOverview")}
      </Button>
    </div>
  );
}

function itemEditorTitleKey(
  dialog: OverviewItemDialogState,
): "header.itemEditorEdit" | "header.itemEditorAddNext" | "header.itemEditorAddCurrent" {
  if (dialog.mode === "edit") return "header.itemEditorEdit";
  return dialog.week === "next" ? "header.itemEditorAddNext" : "header.itemEditorAddCurrent";
}

function OverviewEditorNotices({
  dialog,
  error,
  itemEditor,
}: {
  readonly dialog: OverviewDialogSlice;
  readonly error: string | null;
  readonly itemEditor: ReactNode;
}) {
  const t = useTranslations("leadHeader");
  if (!dialog.dialog) return null;
  const nestedDetails = dialog.dialog.detailsOpen && !dialog.recoveryReason;
  return (
    <OverviewItemDialogSurface
      title={
        dialog.recoveryReason ? t("header.unsavedRecovery") : t(itemEditorTitleKey(dialog.dialog))
      }
      onCancel={nestedDetails ? dialog.dismissDetails : dialog.close}
      restoreFocus={nestedDetails ? dialog.restoreDetailsFocus : undefined}
      requestCloseRef={dialog.requestCloseRef}
    >
      {dialog.recoveryReason ? (
        <OverviewInputRecovery
          dialog={dialog.dialog}
          reason={dialog.recoveryReason}
          onCancel={dialog.close}
          requestCloseRef={dialog.requestCloseRef}
        />
      ) : (
        itemEditor
      )}
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}
    </OverviewItemDialogSurface>
  );
}

function OverviewDialogs({ editor }: { readonly editor: ReadyEditor | null }) {
  if (!editor) return null;
  return (
    <LeadFormDialogs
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

function useOverviewDetailsHref(readyEditor: ReadyEditor | null, targetReportId: string) {
  const searchParams = useSearchParams();
  // Inline details need no duplicate jump link; retain the unavailable-editor route.
  return readyEditor ? undefined : buildStatusOverviewDetailsHref(targetReportId, searchParams);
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
      <LeadOverviewDetails editor={controller.readyEditor} pendingInput={controller.pendingInput} />
    </>
  );
}

function OverviewStatusBanners({
  controller,
  editor,
  refreshError,
  onRefresh,
  hasUnansweredPlans,
  guidedActive,
}: {
  readonly controller: OverviewControllerResult;
  readonly editor: AvailableEditor;
  readonly refreshError: boolean;
  readonly onRefresh: () => void;
  readonly hasUnansweredPlans: boolean;
  readonly guidedActive: boolean;
}) {
  const { readyEditor, model, dialog, itemSlot } = controller;
  return (
    <>
      <EditorAvailabilityNotice editor={editor} />
      {editor.unsavedEdits && <UnsavedEditsPanel unsaved={editor.unsavedEdits} />}
      <OverviewRefreshWarning failed={refreshError} onRetry={onRefresh} />
      <RetainedRecordCopyRequest
        editor={readyEditor}
        model={model}
        pendingInput={controller.pendingInput}
        onOpen={controller.record.openCopy}
      />
      {controller.planPresentation.recovery}
      {controller.recordPresentation.recovery}
      {(dialog.dialog?.detailsOpen === true || (!itemSlot && !controller.activeRecord)) && (
        <OverviewEditorNotices
          dialog={dialog}
          error={dialog.error}
          itemEditor={controller.itemEditor}
        />
      )}
      {(!guidedActive || controller.guided.step !== "preview") && (
        <OverviewReadiness
          hasUnansweredPlans={hasUnansweredPlans}
          readiness={controller.readiness}
          editor={readyEditor}
          pendingInput={controller.pendingInput}
        />
      )}
    </>
  );
}

interface LeadStatusOverviewContentProps {
  readonly targetReportId: string;
  readonly output: Parameters<typeof projectStatusOverview>[0];
  readonly editor: AvailableEditor;
  readonly refreshError: boolean;
  readonly onRefresh: () => void;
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
  const { readyEditor, model, plan, verdict, guided } = controller;
  const detailsHref = useOverviewDetailsHref(readyEditor, targetReportId);
  const guidedActive = controller.canEdit;
  const hasUnansweredPlans = countPendingPlans(controller.lineage) > 0;
  useLandingEntryFocus(readyEditor !== null && (!guidedActive || guided.step === "write"));
  return (
    <SdlcTooltipProvider>
      <StickyWeekTabsProvider>
        <LeadCompletionLayout>
          <div
            className="min-w-0 space-y-3 pb-6 md:pb-0"
            data-testid="lead-status-overview-page"
            data-layout-key="report-page"
            data-layout-stability="position-width"
          >
            {readyEditor && (
              <ReadyOverviewHeader
                editor={readyEditor}
                pendingInput={controller.pendingInput}
                completionActions={controller.completion.completionActions}
                saveStatus={controller.saveStatus}
                blockers={controller.readiness.blockingIssues.length}
                latestUndo={controller.latestUndo}
                fallbackPeriodLabel={model.periods.currentWeek}
                guidedStep={guidedActive ? guided.step : undefined}
                onOpenPreview={() => guided.setStep("preview")}
              />
            )}
            <OverviewStatusBanners
              controller={controller}
              editor={editor}
              refreshError={refreshError}
              onRefresh={onRefresh}
              hasUnansweredPlans={hasUnansweredPlans}
              guidedActive={guidedActive}
            />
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
          </div>
        </LeadCompletionLayout>
        <OverviewPlacementConfirmation
          week={verdict.placement.week}
          choose={verdict.placement.choose}
        />
        <OverviewDialogs editor={readyEditor} />
      </StickyWeekTabsProvider>
    </SdlcTooltipProvider>
  );
}
