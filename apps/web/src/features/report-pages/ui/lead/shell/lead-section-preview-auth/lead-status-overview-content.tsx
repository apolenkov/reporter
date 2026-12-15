"use client";

import { useSearchParams } from "next/navigation";
import type { ComponentProps, ReactNode, RefObject } from "react";

import { SdlcTooltipProvider } from "../../../../../../shared/ui/feedback/sdlc-tooltip";
import {
  countPendingPlans,
  projectStatusOverview,
  StatusOverview,
  type StatusOverviewItem,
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
import type { JSX } from "react";

import { OverviewGrid } from "../lead-form-unfinished-save/lead-overview-grid";
import { OpenWorkRegister } from "../lead-status-overview-2/open-work-register";
import { openWorkOutsideTimeline } from "../lead-status-overview-2/open-work-register-model";
import { OverviewItemDialogSurface } from "../overview-input-provider/overview-item-dialog-surface";
import { RetainedRecordCopyRequest } from "../retained-record-copy-form/retained-record-copy-request";
import { useLandingEntryFocus } from "../retained-record-copy-form/use-landing-entry-focus";
import {
  type AvailableEditor,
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
  readonly moveItem: (
    item: StatusOverviewItem,
    target: "current" | "next",
    focusKey?: string,
  ) => void;
  readonly confirmItem: (item: StatusOverviewItem) => void;
  readonly setItemStatus: NonNullable<ComponentProps<typeof StatusOverview>["onSetStatus"]>;
  readonly setItemStages: NonNullable<ComponentProps<typeof StatusOverview>["onSetStages"]>;
}

function OverviewRefreshWarning({
  failed,
  onRetry,
}: {
  readonly failed: boolean;
  readonly onRetry: () => void;
}) {
  if (!failed) return null;
  return (
    <div
      role="alert"
      className="space-y-2 border-l-2 border-[var(--color-status-at-risk-border)] pl-3 text-sm"
    >
      <p>Overview could not refresh. Showing the last loaded overview.</p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-2 text-[var(--color-primary)] underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        Retry overview
      </button>
    </div>
  );
}

function itemEditorTitle(dialog: OverviewItemDialogState) {
  if (dialog.mode === "edit") return "Edit item";
  return dialog.week === "next" ? "Add to Next week" : "Add to This week";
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
  if (!dialog.dialog) return null;
  const nestedDetails = dialog.dialog.detailsOpen && !dialog.recoveryReason;
  return (
    <OverviewItemDialogSurface
      title={dialog.recoveryReason ? "Unsaved update recovery" : itemEditorTitle(dialog.dialog)}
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

function OverviewOpenWork({
  openWork,
  model,
  blocker,
  onOpen,
}: {
  readonly openWork: ComponentProps<typeof OpenWorkRegister>["query"];
  readonly model: ReturnType<typeof projectStatusOverview>;
  readonly blocker: string | null;
  readonly onOpen: ComponentProps<typeof OpenWorkRegister>["onOpen"];
}) {
  return (
    <OpenWorkRegister
      query={{
        ...openWork,
        openItems: openWorkOutsideTimeline(
          openWork.openItems,
          model.units.flatMap((unit) => unit.columns.priorCommitments.items),
        ),
      }}
      actionsDisabled={blocker !== null}
      disabledReason={blocker}
      onOpen={onOpen}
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

export function LeadStatusOverviewContent({
  targetReportId,
  output,
  editor,
  refreshError,
  onRefresh,
}: LeadStatusOverviewContentProps): JSX.Element {
  const controller = useOverviewController({ targetReportId, output, editor });
  const { readyEditor, model, dialog, plan, verdict } = controller;
  const { itemSlot } = controller;
  const detailsHref = useOverviewDetailsHref(readyEditor, targetReportId);
  useLandingEntryFocus(readyEditor !== null);
  return (
    <SdlcTooltipProvider>
      <LeadCompletionLayout>
        <div
          className="min-w-0 space-y-5"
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
            />
          )}
          <EditorAvailabilityNotice editor={editor} />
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
          <OverviewReadiness
            hasUnansweredPlans={countPendingPlans(controller.lineage) > 0}
            readiness={controller.readiness}
            editor={readyEditor}
            pendingInput={controller.pendingInput}
          />
          <OverviewGrid {...controller} detailsHref={detailsHref} />
          <OverviewOpenWork
            openWork={controller.openWork}
            model={model}
            blocker={controller.openWorkBlocker}
            onOpen={plan.openWork}
          />
          <LeadOverviewDetails editor={readyEditor} pendingInput={controller.pendingInput} />
        </div>
      </LeadCompletionLayout>
      <OverviewPlacementConfirmation
        week={verdict.placement.week}
        choose={verdict.placement.choose}
      />
      <OverviewDialogs editor={readyEditor} />
    </SdlcTooltipProvider>
  );
}
