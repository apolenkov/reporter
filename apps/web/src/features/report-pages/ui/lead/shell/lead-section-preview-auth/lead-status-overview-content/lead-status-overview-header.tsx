"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";

import type { AppLocale } from "../../../../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../../i18n/translate";
import { leadPeriodLabel } from "../../../../../../report-sections";
import type { LeadCompletionActionContract } from "../../../chrome/lead-completion-actions";
import {
  SubmittedSectionAction,
  submittedSectionActionVisible,
} from "../../../chrome/lead-form-dialogs/lead-form-header-actions";
import { LeadOverviewReviewFeedback } from "../../../chrome/lead-form-toolbar-layout/lead-overview-review-feedback";
import { LeadWeekPageHeader } from "../../../week-page/header/lead-week-page-header";
import type { GuidedWeeklyStep } from "../../guided-weekly-flow/guided-weekly-model";
import type { LeadFormEditorHandle } from "../../use-lead-form-data/use-lead-form-editor";
import type { LatestOverviewUndo } from "../../use-overview-record-editor/use-overview-undo";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

const PRIMARY_CLASS =
  "min-h-[var(--touch-target-min)] max-w-full rounded-[var(--radius-md)] whitespace-normal";

interface OverviewSubmitProps {
  readonly guidedStep: GuidedWeeklyStep | undefined;
  readonly pendingInput: boolean;
  readonly blockers: number;
  readonly completionActions: LeadCompletionActionContract;
  readonly onOpenPreview: (() => void) | undefined;
}

const submitOpensPreview = ({ guidedStep }: OverviewSubmitProps) =>
  guidedStep !== undefined && guidedStep !== "preview";

function submitClass({ blockers, pendingInput }: OverviewSubmitProps) {
  if (blockers === 0 || pendingInput) return PRIMARY_CLASS;
  return `${PRIMARY_CLASS} border-primary bg-card text-primary hover:bg-success`;
}

// Mount Review before looking up its first blocking item.
function pressSubmit(props: OverviewSubmitProps) {
  const open = submitOpensPreview(props);
  if (open && props.onOpenPreview) flushSync(props.onOpenPreview);
  if (props.blockers > 0) focusBlockers();
  else if (!open) props.completionActions.onSubmit();
}

function OverviewSubmit(props: OverviewSubmitProps) {
  const { pendingInput, blockers, completionActions } = props;
  const t = useTranslations("leadHeader");
  const opensPreview = submitOpensPreview(props);
  return (
    <Button
      type="button"
      className={submitClass(props)}
      variant={blockers ? "secondary" : "default"}
      reserveLabels={[t("header.whatToFix"), t("header.submit")]}
      data-testid="lead-completion-submit"
      aria-disabled={
        opensPreview
          ? pendingInput
          : pendingInput || (blockers === 0 && completionActions.submitDisabled)
      }
      onUnavailable={() => {
        if (pendingInput)
          toast.info(completionActions.submitDisabledReason ?? t("header.pendingInputHint"));
        else focusBlockers();
      }}
      onClick={() => {
        pressSubmit(props);
      }}
    >
      {blockers ? t("header.whatToFix") : t("header.submit")}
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

interface ReadyOverviewHeaderProps {
  readonly pendingInput: boolean;
  readonly saveStatus: string | undefined;
  readonly blockers: number;
  readonly latestUndo?: LatestOverviewUndo | null | undefined;
  readonly fallbackPeriodLabel?: string | undefined;
  readonly guidedStep?: GuidedWeeklyStep | undefined;
  readonly onOpenPreview?: (() => void) | undefined;
  readonly editor: ReadyEditor;
  readonly completionActions: LeadCompletionActionContract;
  /** No product or activity is assigned, so there is nothing to submit. */
  readonly emptySet: boolean;
}

function submitVisible(props: ReadyOverviewHeaderProps): boolean {
  return !props.editor.view.viewModel.isReadOnly && !props.emptySet;
}

function reopenVisible(props: ReadyOverviewHeaderProps): boolean {
  const { viewModel, isSubmitted, data } = props.editor.view;
  if (!isSubmitted || data.isForeignSlidesDeck) return false;
  return (
    props.pendingInput ||
    submittedSectionActionVisible({
      authorRole: viewModel.currentUser.authorRole,
      canRequestReopen: viewModel.canRequestReopen,
      hasPendingReopen: viewModel.hasPendingReopen,
    })
  );
}

// The pinned phone bar must know when nothing but the «more» menu would stay.
function overviewPrimaryActionsVisible(props: ReadyOverviewHeaderProps): boolean {
  return submitVisible(props) || reopenVisible(props);
}

function primaryActions(props: ReadyOverviewHeaderProps) {
  const { editor, pendingInput } = props;
  return (
    <>
      <ReopenAction editor={editor} pendingInput={pendingInput} />
      {submitVisible(props) ? (
        <OverviewSubmit
          guidedStep={props.guidedStep}
          pendingInput={pendingInput}
          blockers={props.blockers}
          completionActions={props.completionActions}
          onOpenPreview={props.onOpenPreview}
        />
      ) : null}
    </>
  );
}

export function ReadyOverviewHeader(props: ReadyOverviewHeaderProps): JSX.Element {
  const { editor, pendingInput, latestUndo } = props;
  const { viewModel, data } = editor.view;
  const periodLabel = leadPeriodLabel(viewModel, data.byPeriodData?.section.reportId);
  return (
    <>
      <LeadWeekPageHeader
        view={editor.view}
        pendingInput={pendingInput}
        saveStatus={props.saveStatus}
        fallbackPeriodLabel={periodLabel ?? props.fallbackPeriodLabel}
        showPasteHint={props.guidedStep === "write"}
        undo={!viewModel.isReadOnly && latestUndo ? <UndoAction latestUndo={latestUndo} /> : null}
        retry={<RetryOverviewSave editor={editor} pendingInput={pendingInput} />}
        primary={overviewPrimaryActionsVisible(props) ? primaryActions(props) : null}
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
      data-overview-retry=""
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

// Scroll padding can move a fully visible item. Compare against the actual
// sticky header and phone bar before asking the browser to reveal anything.
function visibleBlocker(item: HTMLElement): boolean {
  const port = item.closest(".lead-completion-scrollport");
  const bounds = port?.getBoundingClientRect();
  const header = port?.querySelector(".lead-week-header");
  const bar = document.querySelector(".lead-week-actions");
  const top = header?.getBoundingClientRect().bottom ?? 0;
  const bottom =
    bar && getComputedStyle(bar).position === "fixed"
      ? bar.getBoundingClientRect().top
      : window.innerHeight;
  const rect = item.getBoundingClientRect();
  return (
    rect.height > 0 &&
    rect.top >= Math.max(0, top, bounds?.top ?? 0) &&
    rect.bottom <= Math.min(bottom, bounds?.bottom ?? window.innerHeight)
  );
}

function focusBlockers() {
  const panel = document.getElementById("overview-readiness");
  const first = panel?.querySelector<HTMLElement>("[data-blocking-issues] > li");
  if (!first) {
    panel?.focus();
    return;
  }
  first.focus({ preventScroll: true });
  if (visibleBlocker(first)) return;
  first.scrollIntoView({ block: "nearest" });
  // A wrapped sticky header can be taller than the reserved scroll padding.
  const port = first.closest(".lead-completion-scrollport");
  const header = port?.querySelector(".lead-week-header");
  if (!header || getComputedStyle(header).position !== "sticky") return;
  const gap = first.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
  if (gap < 0) port?.scrollBy({ top: Math.floor(gap) });
}
