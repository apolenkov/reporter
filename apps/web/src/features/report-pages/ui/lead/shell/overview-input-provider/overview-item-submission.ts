import { type SetStateAction, useEffect } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  createOverviewComposerState,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import {
  closeOverviewDialog,
  driveDiscard,
} from "../overview-active-record/overview-discard-settlement";
import {
  type AcknowledgedOverviewItem,
  overviewAcknowledgedItem,
} from "../overview-editor-recovery/overview-editor-recovery";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import type { OverviewCreatedFocus } from "../use-open-work-register/use-overview-focus-return";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
type SetDialog = (action: SetStateAction<OverviewItemDialogState | null>) => void;

export { closeOverviewDialog };

export function shouldResetSubmittedInput(submitted: unknown, current: unknown): boolean {
  return JSON.stringify(submitted) === JSON.stringify(current);
}

interface SubmissionContext {
  readonly editor: ReadyEditor | null;
  readonly dialog: OverviewItemDialogState | null;
  readonly recoveryReason: string | null;
  readonly setDialog: SetDialog;
  readonly locale?: AppLocale | undefined;
}

function submittedScopeMatches(editor: ReadyEditor, dialog: OverviewItemDialogState): boolean {
  return (
    dialog.generation === editor.generation &&
    dialog.submission?.receiptScope === editor.draft.receiptScope
  );
}

interface DriveRefs {
  readonly startedAttempt: { current: number | null };
  readonly createdFocus: { current: OverviewCreatedFocus | null };
}

// The save this effect started must still be the open attempt, with no failed
// write and no recovery in force, before its confirmed receipt may close.
function acknowledgedAttempt({
  editor,
  dialog,
  startedAttempt,
  recoveryReason,
  locale,
}: {
  readonly editor: ReadyEditor;
  readonly dialog: OverviewItemDialogState;
  readonly startedAttempt: { current: number | null };
  readonly recoveryReason: string | null;
  readonly locale: AppLocale;
}): AcknowledgedOverviewItem | undefined {
  const attempt = dialog.submission?.attempt;
  if (
    attempt === undefined ||
    startedAttempt.current !== attempt ||
    editor.draft.autosave.state === "error" ||
    recoveryReason
  )
    return undefined;
  return overviewAcknowledgedItem(editor, dialog, locale);
}

// Only a plain create closes onto its new item. Add-another keeps the composer
// open, and cancel or edit exits never reach this function with a target.
function rememberCreatedFocus(
  refs: Pick<DriveRefs, "createdFocus">,
  dialog: OverviewItemDialogState,
  acknowledged: AcknowledgedOverviewItem,
): void {
  if (dialog.mode !== "create" || dialog.submission?.addAnother) return;
  const { createdFocus } = refs;
  createdFocus.current = {
    identity: acknowledged.stableId,
    week: acknowledged.week,
  };
}

type Submission = NonNullable<OverviewItemDialogState["submission"]>;

// The acknowledged request becomes the edit baseline, so only the
// unsent typing remains as the lead's own pending change. The receipt's
// confirmed stableId keeps the dialog bound to the saved record even when
// the row was opened before it had any persistent id.
function withUnsentTyping(
  current: OverviewItemDialogState,
  submission: Submission,
  stableId: string,
): OverviewItemDialogState {
  return current.mode === "edit"
    ? {
        ...current,
        item: { ...submission.item, stableId },
        stableId,
        target: { ...current.target, source: current.week },
        submission: null,
      }
    : { ...current, submission: null };
}

function nextComposer(
  editor: ReadyEditor,
  current: Extract<OverviewItemDialogState, { mode: "create" }>,
): OverviewItemDialogState | null {
  if (current.contextual && !current.detailsOpen) return null;
  const target = { ...current.target, source: current.week };
  return {
    ...current,
    ...createOverviewComposerState(editor, target, null),
    detailsBaseline: undefined,
    target,
    seq: current.seq + 1,
  };
}

// The settlement is the acknowledged save whose receipt settles the dialog,
// with the stableId already checked against that receipt.
interface AcknowledgedSettlement {
  readonly editor: ReadyEditor;
  readonly submission: Submission;
  readonly stableId: string;
}

function settledDialog(
  current: OverviewItemDialogState | null,
  settled: AcknowledgedSettlement,
): OverviewItemDialogState | null {
  const { editor, submission, stableId } = settled;
  if (current?.submission?.attempt !== submission.attempt) return current;
  // Typing after the dispatch is not covered by the acknowledged request.
  if (!shouldResetSubmittedInput(submission.inputSnapshot, current.draftStore.getSnapshot()))
    return withUnsentTyping(current, submission, stableId);
  if (current.mode !== "create" || !submission.addAnother) return null;
  return nextComposer(editor, current);
}

function finishAcknowledgedSubmission({
  editor,
  dialog,
  setDialog,
  createdFocus,
  acknowledged,
}: {
  editor: ReadyEditor;
  dialog: OverviewItemDialogState;
  setDialog: SetDialog;
  createdFocus: DriveRefs["createdFocus"];
  acknowledged: AcknowledgedOverviewItem;
}): void {
  const submission = dialog.submission;
  if (!submission) return;
  if (shouldResetSubmittedInput(submission.inputSnapshot, dialog.draftStore.getSnapshot()))
    rememberCreatedFocus({ createdFocus }, dialog, acknowledged);
  setDialog((current) =>
    settledDialog(current, { editor, submission, stableId: acknowledged.stableId }),
  );
}

function markSubmission(
  setDialog: SetDialog,
  attempt: number,
  mark: { readonly saveArmed: true } | { readonly activityObserved: true },
): void {
  setDialog((current) =>
    current?.submission?.attempt === attempt
      ? { ...current, submission: { ...current.submission, ...mark } }
      : current,
  );
}

function autosaveIsActive(autosave: ReadyEditor["draft"]["autosave"]): boolean {
  return (
    autosave.dirty ||
    autosave.isInFlight ||
    autosave.state === "pending" ||
    autosave.state === "saving" ||
    autosave.state === "error"
  );
}

function startSaveOnce(
  refs: Pick<DriveRefs, "startedAttempt">,
  editor: ReadyEditor,
  { attempt, token }: Submission,
): void {
  const { startedAttempt } = refs;
  if (startedAttempt.current === attempt) return;
  startedAttempt.current = attempt;
  queueMicrotask(() => {
    if (startedAttempt.current === attempt) void editor.draft.savePersisted(token);
  });
}

type ArmedSubmission = SubmissionContext &
  DriveRefs & {
    readonly editor: ReadyEditor;
    readonly dialog: OverviewItemDialogState;
  };

function settleAcknowledged(drive: ArmedSubmission): void {
  const { editor, dialog, recoveryReason, setDialog, startedAttempt, createdFocus } = drive;
  const acknowledged = acknowledgedAttempt({
    editor,
    dialog,
    startedAttempt,
    recoveryReason,
    locale: drive.locale ?? "en",
  });
  if (!acknowledged) return;
  startedAttempt.current = null;
  finishAcknowledgedSubmission({ editor, dialog, setDialog, createdFocus, acknowledged });
}

function driveArmedSubmission(drive: ArmedSubmission, submission: Submission): void {
  const { editor, recoveryReason, setDialog } = drive;
  if (autosaveIsActive(editor.draft.autosave) && !submission.activityObserved) {
    markSubmission(setDialog, submission.attempt, { activityObserved: true });
  }
  if (!recoveryReason) startSaveOnce(drive, editor, submission);
  settleAcknowledged(drive);
}

// Plain function so the mutable attempt ref can be written outside a hook body.
function driveOverviewSubmission(drive: SubmissionContext & DriveRefs): void {
  const { editor, dialog, setDialog } = drive;
  const submission = dialog?.submission;
  if (!editor || !dialog || !submission || !submittedScopeMatches(editor, dialog)) return;
  if (submission.discard) {
    driveDiscard(editor, dialog, setDialog);
    return;
  }
  if (!submission.saveArmed) {
    markSubmission(setDialog, submission.attempt, { saveArmed: true });
    return;
  }
  driveArmedSubmission({ ...drive, editor, dialog }, submission);
}

export function useOverviewSubmissionDriver({
  editor,
  dialog,
  recoveryReason,
  setDialog,
  startedAttempt,
  createdFocus,
  locale,
}: SubmissionContext & DriveRefs): void {
  useEffect(() => {
    driveOverviewSubmission({
      editor,
      dialog,
      recoveryReason,
      setDialog,
      startedAttempt,
      createdFocus,
      locale,
    });
  }, [dialog, editor, recoveryReason, setDialog, startedAttempt, createdFocus, locale]);
}

export function overviewSaveFailure(
  editor: ReadyEditor | null,
  dialog: OverviewItemDialogState | null,
  locale: AppLocale = "en",
): string | null {
  return dialog?.submission && editor?.draft.autosave.state === "error"
    ? createTranslatorFor(locale, "leadErrors")("overview.saveFailedStillHere")
    : null;
}
