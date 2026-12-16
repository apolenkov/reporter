"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { ComponentProps } from "react";
import type { JSX } from "react";
import { toast } from "sonner";

import { leadPeriodLabel } from "../../../../../report-sections";
import { LeadFormHeaderActions } from "../../chrome/lead-form-dialogs/lead-form-header-actions";
import { LeadOverviewToolbarControls } from "../../chrome/lead-form-dialogs/lead-form-toolbar-controls";
import { LeadOverviewReviewFeedback } from "../../chrome/lead-form-toolbar-layout/lead-overview-review-feedback";
import type { GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import type { LatestOverviewUndo } from "../use-overview-record-editor/use-overview-undo";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

function OverviewToolbarSubmit({
  guidedStep,
  pendingInput,
  blockers,
  completionActions,
  onOpenPreview,
}: {
  readonly guidedStep: GuidedWeeklyStep | undefined;
  readonly pendingInput: boolean;
  readonly blockers: number;
  readonly completionActions: ComponentProps<typeof LeadFormHeaderActions>["completionActions"];
  readonly onOpenPreview: (() => void) | undefined;
}) {
  const label = blockers > 0 ? `Submit · ${String(blockers)} to fix` : "Submit";
  if (guidedStep !== undefined && guidedStep !== "preview") {
    return (
      <Button
        type="button"
        variant="outline"
        className="hidden md:inline-flex"
        data-testid="lead-completion-submit"
        aria-disabled={pendingInput}
        onUnavailable={() => focusBlockers(blockers)}
        onClick={() => {
          if (onOpenPreview) onOpenPreview();
          else focusBlockers(blockers);
        }}
      >
        {label}
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant={guidedStep === "preview" ? "outline" : "default"}
      className={guidedStep === "preview" ? "hidden md:inline-flex" : "overview-submit"}
      data-testid="lead-completion-submit"
      aria-disabled={!!blockers || completionActions.submitDisabled}
      onUnavailable={() => focusBlockers(blockers)}
      onClick={completionActions.onSubmit}
    >
      {label}
    </Button>
  );
}

function OverviewToolbarCompletion({
  editor,
  pendingInput,
  saveStatus,
  blockers,
  latestUndo,
  guidedStep,
  onOpenPreview,
  completionActions,
}: {
  readonly editor: ReadyEditor;
  readonly pendingInput: boolean;
  readonly saveStatus: string | undefined;
  readonly blockers: number;
  readonly latestUndo: LatestOverviewUndo | null | undefined;
  readonly guidedStep: GuidedWeeklyStep | undefined;
  readonly onOpenPreview: (() => void) | undefined;
  readonly completionActions: ComponentProps<typeof LeadFormHeaderActions>["completionActions"];
}) {
  return (
    <div className="flex items-center gap-2">
      <span data-testid="overview-save-state" role="status" className="text-sm">
        {editor.view.isSubmitted ? "Submitted" : saveStatus}
      </span>
      {!editor.view.viewModel.isReadOnly && latestUndo ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="overview-undo-btn"
          title={`Undo: ${latestUndo.label}`}
          aria-label={`Undo last change: ${latestUndo.label}`}
          onClick={latestUndo.trigger}
        >
          Undo
        </Button>
      ) : null}
      {!editor.view.viewModel.isReadOnly && (
        <OverviewToolbarSubmit
          guidedStep={guidedStep}
          pendingInput={pendingInput}
          blockers={blockers}
          completionActions={completionActions}
          onOpenPreview={onOpenPreview}
        />
      )}
      <RetryOverviewSave editor={editor} pendingInput={pendingInput} />
    </div>
  );
}

export function ReadyOverviewHeader({
  editor,
  pendingInput,
  saveStatus,
  blockers,
  latestUndo,
  fallbackPeriodLabel,
  guidedStep,
  onOpenPreview,
  completionActions,
}: {
  readonly pendingInput: boolean;
  readonly saveStatus: string | undefined;
  readonly blockers: number;
  readonly latestUndo?: LatestOverviewUndo | null | undefined;
  readonly fallbackPeriodLabel?: string | undefined;
  readonly guidedStep?: GuidedWeeklyStep | undefined;
  readonly onOpenPreview?: (() => void) | undefined;
  readonly editor: ReadyEditor;
  readonly completionActions: ComponentProps<typeof LeadFormHeaderActions>["completionActions"];
}): JSX.Element {
  const periodLabel = leadPeriodLabel(
    editor.view.viewModel,
    editor.view.data.byPeriodData?.section.reportId,
  );
  return (
    <>
      <LeadFormHeaderActions
        overview
        pendingInput={pendingInput}
        viewModel={editor.view.viewModel}
        writeActions={editor.view.writeActions}
        periodLabel={periodLabel ?? fallbackPeriodLabel}
        completionActions={completionActions}
        isSlidesMode={false}
        isForeignSlidesDeck={editor.view.data.isForeignSlidesDeck}
        isSubmitted={editor.view.isSubmitted}
        announceAutosave={false}
      />
      {editor.view.isSubmitted && <p>This report is read-only.</p>}
      <LeadOverviewToolbarControls
        completion={
          <OverviewToolbarCompletion
            editor={editor}
            pendingInput={pendingInput}
            saveStatus={saveStatus}
            blockers={blockers}
            latestUndo={latestUndo}
            guidedStep={guidedStep}
            onOpenPreview={onOpenPreview}
            completionActions={completionActions}
          />
        }
        fallbackPeriodLabel={periodLabel ?? fallbackPeriodLabel}
        viewModel={editor.view.viewModel}
        leadSubmittedAt={editor.view.data.byPeriodData?.section.submittedAt ?? null}
        showArchivePeriods={editor.view.showArchivePeriods}
        onShowArchivePeriodsChange={editor.view.onShowArchivePeriodsChange}
        toolbarVisibility={editor.view.data.toolbarVisibility}
        onVisibilityChange={editor.view.data.onRecordVisibilityChange}
        targetReportId={editor.view.data.targetReportId}
      />
      {editor.view.data.byPeriodData?.section ? (
        <LeadOverviewReviewFeedback
          section={editor.view.data.byPeriodData.section}
          placement="priority"
        />
      ) : null}
    </>
  );
}

function retrySaveBlockedReason(
  pendingInput: boolean,
  recovery: ReadyEditor["draft"]["saveRecovery"],
): string | undefined {
  if (pendingInput) return "Retry saving in the open form.";
  if (recovery && recovery.phase !== "ambiguous") return "Resolve the saved update first.";
  return undefined;
}

function RetryOverviewSave({
  editor,
  pendingInput,
}: {
  editor: ReadyEditor;
  pendingInput: boolean;
}) {
  if (editor.draft.autosave.state !== "error") return null;
  const recovery = editor.draft.saveRecovery;
  const reason = retrySaveBlockedReason(pendingInput, recovery);
  return (
    <Button
      variant="ghost"
      aria-disabled={!!reason}
      title={reason}
      aria-description={reason}
      onClick={() => {
        if (recovery) editor.draft.retrySameAttempt?.(recovery.token);
        else void editor.draft.autosave.forceSave();
      }}
    >
      Retry save
    </Button>
  );
}

function focusBlockers(blockers: number) {
  const panel = document.getElementById("overview-readiness");
  if (panel instanceof HTMLDetailsElement) panel.open = true;
  panel?.focus();
  if (blockers) {
    const items = blockers === 1 ? "this item" : `these ${blockers} items`;
    toast.info(`Not submitted. Finish ${items} first.`);
  }
}
