import { type SetStateAction, useEffect } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  createOverviewComposerState,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { settleOriginalBeforeDiscard } from "../overview-active-record/overview-discard-settlement";
import {
  type AcknowledgedOverviewItem,
  overviewAcknowledgedItem,
} from "../overview-active-record/overview-editor-recovery";
import { abandonedSaveRestorePatch } from "../overview-record-state/overview-save-restore";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import type { OverviewCreatedFocus } from "../use-open-work-register/use-overview-focus-return";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
type SetDialog = (action: SetStateAction<OverviewItemDialogState | null>) => void;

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

function driveDiscard(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  setDialog: SetDialog,
): void {
  const discard = dialog.submission?.discard;
  if (!discard || discard.armed || discard.failed) return;
  // The compensating write is only meaningful once the original request is
  // settled: an ambiguous one is first re-sent verbatim, a conflicting or
  // restricted one is reconciled by the owner and is never compensated here.
  const recovery = editor.draft.saveRecovery;
  if (recovery?.token === dialog.submission.token) {
    settleOriginalBeforeDiscard(editor, recovery, discard, setDialog);
    return;
  }
  setDialog((current) =>
    current?.submission?.discard?.token === discard.token
      ? {
          ...current,
          submission: {
            ...current.submission,
            discard: { ...discard, armed: true },
          },
        }
      : current,
  );
  // This effect runs before the autosave hook re-stamps the restored payload,
  // so the save is deferred until the restore patch has reached the engine.
  queueMicrotask(() => {
    void editor.draft.savePersisted(discard.token).then((result) => {
      setDialog((current) => {
        if (
          current?.submission?.discard?.token !== discard.token ||
          current.generation !== dialog.generation
        )
          return current;
        return result.status === "accepted"
          ? null
          : {
              ...current,
              submission: {
                ...current.submission,
                discard: { ...discard, armed: true, failed: true },
              },
            };
      });
    });
  });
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
  createdFocus: { current: OverviewCreatedFocus | null },
  dialog: OverviewItemDialogState,
  acknowledged: AcknowledgedOverviewItem,
): void {
  if (dialog.mode !== "create" || dialog.submission?.addAnother) return;
  createdFocus.current = {
    identity: acknowledged.stableId,
    week: acknowledged.week,
  };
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
    rememberCreatedFocus(createdFocus, dialog, acknowledged);
  setDialog((current) => {
    if (current?.submission?.attempt !== submission.attempt) return current;
    // Typing after the dispatch is not covered by the acknowledged request.
    if (!shouldResetSubmittedInput(submission.inputSnapshot, current.draftStore.getSnapshot()))
      // The acknowledged request becomes the edit baseline, so only the
      // unsent typing remains as the lead's own pending change.
      return current.mode === "edit"
        ? {
            ...current,
            item: submission.item,
            target: { ...current.target, source: current.week },
            submission: null,
          }
        : { ...current, submission: null };
    if (current.mode !== "create" || !submission.addAnother) return null;
    if (current.contextual && !current.detailsOpen) return null;
    const target = { ...current.target, source: current.week };
    return {
      ...current,
      ...createOverviewComposerState(editor, target, null),
      detailsBaseline: undefined,
      target,
      seq: current.seq + 1,
    };
  });
}

// Plain function so the mutable attempt ref can be written outside a hook body.
function driveOverviewSubmission({
  editor,
  dialog,
  recoveryReason,
  setDialog,
  startedAttempt,
  createdFocus,
  locale,
}: SubmissionContext & DriveRefs): void {
  const submission = dialog?.submission;
  if (!editor || !dialog || !submission) return;
  if (!submittedScopeMatches(editor, dialog)) return;
  if (submission.discard) {
    driveDiscard(editor, dialog, setDialog);
    return;
  }
  if (!submission.saveArmed) {
    setDialog((current) =>
      current?.submission?.attempt === submission.attempt
        ? {
            ...current,
            submission: { ...current.submission, saveArmed: true },
          }
        : current,
    );
    return;
  }
  const autosave = editor.draft.autosave;
  const active =
    autosave.dirty ||
    autosave.isInFlight ||
    autosave.state === "pending" ||
    autosave.state === "saving" ||
    autosave.state === "error";
  if (active && !submission.activityObserved) {
    setDialog((current) =>
      current?.submission?.attempt === submission.attempt
        ? {
            ...current,
            submission: { ...current.submission, activityObserved: true },
          }
        : current,
    );
  }
  if (!recoveryReason && startedAttempt.current !== submission.attempt) {
    startedAttempt.current = submission.attempt;
    const attempt = submission.attempt;
    queueMicrotask(() => {
      if (startedAttempt.current === attempt) void editor.draft.savePersisted(submission.token);
    });
  }
  const acknowledged = acknowledgedAttempt({
    editor,
    dialog,
    startedAttempt,
    recoveryReason,
    locale: locale ?? "en",
  });
  if (acknowledged) {
    startedAttempt.current = null;
    finishAcknowledgedSubmission({
      editor,
      dialog,
      setDialog,
      createdFocus,
      acknowledged,
    });
  }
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

function closeRecoveryDialog({ editor, dialog, setDialog }: SubmissionContext): void {
  if (dialog?.submission) {
    // A write that may have landed is never dismissed from a detached context;
    // only a reconciliation answer proves nothing is in flight any more.
    if (editor?.draft.saveRecovery?.phase !== "reconciliation") return;
    // Dismissal releases the save barrier when every copy answered a conflict,
    // so the Lead's next edits autosave again; other answers keep it.
    editor.draft.abandonPersisted(dialog.submission.token);
  }
  setDialog(null);
}

// Closing an abandoned save restores the pre-edit draft through a guarded
// compensating write; recovery dialogs never wrote anything, so they restore
// nothing. After possible dispatch the cancel is only intent until that write
// is confirmed against the then-current state.
export function closeOverviewDialog(context: SubmissionContext): void {
  const { editor, dialog, recoveryReason, setDialog } = context;
  if (dialog?.submission?.discard) {
    if (dialog.submission.discard.failed) {
      editor?.draft.abandonPersisted(dialog.submission.discard.token);
      setDialog(null);
    }
    return;
  }
  if (recoveryReason) {
    closeRecoveryDialog(context);
    return;
  }
  const restore =
    editor && dialog ? abandonedSaveRestorePatch(editor, dialog, context.locale ?? "en") : null;
  if (editor && dialog?.submission && restore) {
    editor.draft.apply(restore);
    setDialog({
      ...dialog,
      submission: {
        ...dialog.submission,
        discard: { token: crypto.randomUUID(), armed: false, failed: false },
      },
    });
    return;
  }
  setDialog(null);
}
