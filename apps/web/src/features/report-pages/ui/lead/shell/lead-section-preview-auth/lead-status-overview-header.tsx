"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { leadPeriodLabel } from "../../../../../report-sections";
import type { LeadCompletionActionContract } from "../../chrome/lead-completion-actions";
import { SubmittedSectionAction } from "../../chrome/lead-form-dialogs/lead-form-header-actions";
import { LeadOverviewReviewFeedback } from "../../chrome/lead-form-toolbar-layout/lead-overview-review-feedback";
import { LeadWeekPageHeader } from "../../week-page/lead-week-page-header";
import type { GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import type { LatestOverviewUndo } from "../use-overview-record-editor/use-overview-undo";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

const PRIMARY_CLASS =
  "min-h-[var(--touch-target-min)] max-w-full rounded-[var(--radius-md)] whitespace-normal";

// One Submit on every tab: before Review it opens Review, there it asks to confirm.
function OverviewSubmit({
  guidedStep,
  pendingInput,
  blockers,
  completionActions,
  onOpenPreview,
}: {
  readonly guidedStep: GuidedWeeklyStep | undefined;
  readonly pendingInput: boolean;
  readonly blockers: number;
  readonly completionActions: LeadCompletionActionContract;
  readonly onOpenPreview: (() => void) | undefined;
}) {
  const t = useTranslations("leadHeader");
  const locale = useAppLocale();
  const opensPreview = guidedStep !== undefined && guidedStep !== "preview";
  return (
    <Button
      type="button"
      className={PRIMARY_CLASS}
      data-testid="lead-completion-submit"
      aria-disabled={opensPreview ? pendingInput : !!blockers || completionActions.submitDisabled}
      onUnavailable={() => focusBlockers(blockers, locale)}
      onClick={() => {
        if (!opensPreview) completionActions.onSubmit();
        else if (onOpenPreview) onOpenPreview();
        else focusBlockers(blockers, locale);
      }}
    >
      {blockers > 0 ? t("header.submitWithFix", { count: blockers }) : t("header.submit")}
    </Button>
  );
}

// The way back from a submitted report takes the place of Submit.
function ReopenAction({
  editor,
  pendingInput,
}: {
  readonly editor: ReadyEditor;
  readonly pendingInput: boolean;
}) {
  const t = useTranslations("leadHeader");
  const { viewModel, writeActions, isSubmitted, data } = editor.view;
  if (!isSubmitted || data.isForeignSlidesDeck) return null;
  return (
    <fieldset disabled={pendingInput} className="min-w-0 border-0 p-0">
      <legend className="sr-only">{t("header.actionsLegend")}</legend>
      <SubmittedSectionAction
        authorRole={viewModel.currentUser.authorRole}
        canRequestReopen={viewModel.canRequestReopen}
        hasPendingReopen={viewModel.hasPendingReopen}
        writeActions={writeActions}
      />
      {pendingInput ? (
        <p className="text-compact text-[var(--color-muted-foreground)]">
          {t("header.pendingInputHint")}
        </p>
      ) : null}
    </fieldset>
  );
}

function UndoAction({ latestUndo }: { readonly latestUndo: LatestOverviewUndo }) {
  const t = useTranslations("leadHeader");
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      data-testid="overview-undo-btn"
      title={t("header.undoTitle", { label: latestUndo.label })}
      aria-label={t("header.undoAria", { label: latestUndo.label })}
      onClick={latestUndo.trigger}
    >
      {t("header.undo")}
    </Button>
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
  readonly completionActions: LeadCompletionActionContract;
}): JSX.Element {
  const { viewModel, data } = editor.view;
  const periodLabel = leadPeriodLabel(viewModel, data.byPeriodData?.section.reportId);
  return (
    <>
      <LeadWeekPageHeader
        view={editor.view}
        pendingInput={pendingInput}
        saveStatus={saveStatus}
        fallbackPeriodLabel={periodLabel ?? fallbackPeriodLabel}
        showPasteHint={guidedStep === "write"}
        undo={!viewModel.isReadOnly && latestUndo ? <UndoAction latestUndo={latestUndo} /> : null}
        retry={<RetryOverviewSave editor={editor} pendingInput={pendingInput} />}
        primary={
          <>
            <ReopenAction editor={editor} pendingInput={pendingInput} />
            {viewModel.isReadOnly ? null : (
              <OverviewSubmit
                guidedStep={guidedStep}
                pendingInput={pendingInput}
                blockers={blockers}
                completionActions={completionActions}
                onOpenPreview={onOpenPreview}
              />
            )}
          </>
        }
      />
      {data.byPeriodData?.section ? (
        <LeadOverviewReviewFeedback section={data.byPeriodData.section} placement="priority" />
      ) : null}
    </>
  );
}

function retrySaveBlockedReason(
  pendingInput: boolean,
  recovery: ReadyEditor["draft"]["saveRecovery"],
  locale: AppLocale,
): string | undefined {
  const t = createTranslatorFor(locale, "leadHeader");
  if (pendingInput) return t("header.retrySaveBlockedPending");
  if (recovery && recovery.phase !== "ambiguous") return t("header.retrySaveBlockedRecovery");
  return undefined;
}

function RetryOverviewSave({
  editor,
  pendingInput,
}: {
  readonly editor: ReadyEditor;
  readonly pendingInput: boolean;
}) {
  const t = useTranslations("leadHeader");
  const locale = useAppLocale();
  if (editor.draft.autosave.state !== "error") return null;
  const recovery = editor.draft.saveRecovery;
  const reason = retrySaveBlockedReason(pendingInput, recovery, locale);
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
      {t("header.retrySave")}
    </Button>
  );
}

function focusBlockers(blockers: number, locale: AppLocale) {
  const panel = document.getElementById("overview-readiness");
  if (panel instanceof HTMLDetailsElement) panel.open = true;
  panel?.focus();
  if (blockers) {
    toast.info(
      createTranslatorFor(locale, "leadHeader")("header.notSubmitted", { count: blockers }),
    );
  }
}
