import type { SetStateAction } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { abandonedSaveRestorePatch } from "../overview-record-state/overview-save-restore";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
type SetDialog = (action: SetStateAction<OverviewItemDialogState | null>) => void;

type Discard = NonNullable<NonNullable<OverviewItemDialogState["submission"]>["discard"]>;

interface PendingDiscard {
  readonly discard: Discard;
  readonly setDialog: SetDialog;
}

function markDiscard({ discard, setDialog }: PendingDiscard, next: Discard) {
  setDialog((current) =>
    current?.submission?.discard?.token === discard.token
      ? { ...current, submission: { ...current.submission, discard: next } }
      : current,
  );
}

function settleOriginalBeforeDiscard(
  editor: ReadyEditor,
  recovery: NonNullable<ReadyEditor["draft"]["saveRecovery"]>,
  pending: PendingDiscard,
): void {
  const { discard } = pending;
  if (recovery.phase === "reconciliation") {
    markDiscard(pending, { ...discard, armed: true, failed: true });
    return;
  }
  if (recovery.phase !== "ambiguous" || recovery.pendingTransports > 0) return;
  if (discard.retried) {
    markDiscard(pending, { ...discard, armed: true, failed: true });
    return;
  }
  markDiscard(pending, { ...discard, retried: true });
  editor.draft.retrySameAttempt?.(recovery.token);
}

function afterCompensation(
  current: OverviewItemDialogState | null,
  {
    discard,
    generation,
    accepted,
  }: {
    readonly discard: Discard;
    readonly generation: string | null;
    readonly accepted: boolean;
  },
): OverviewItemDialogState | null {
  if (current?.submission?.discard?.token !== discard.token || current.generation !== generation)
    return current;
  return accepted
    ? null
    : {
        ...current,
        submission: {
          ...current.submission,
          discard: { ...discard, armed: true, failed: true },
        },
      };
}

export function driveDiscard(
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
    settleOriginalBeforeDiscard(editor, recovery, { discard, setDialog });
    return;
  }
  markDiscard({ discard, setDialog }, { ...discard, armed: true });
  // This effect runs before the autosave hook re-stamps the restored payload,
  // so the save is deferred until the restore patch has reached the engine.
  queueMicrotask(() => {
    void editor.draft.savePersisted(discard.token).then((result) => {
      const accepted = result.status === "accepted";
      setDialog((current) =>
        afterCompensation(current, { discard, generation: dialog.generation, accepted }),
      );
    });
  });
}

interface CloseContext {
  readonly editor: ReadyEditor | null;
  readonly dialog: OverviewItemDialogState | null;
  readonly recoveryReason: string | null;
  readonly setDialog: SetDialog;
  readonly locale?: AppLocale | undefined;
}

function closeRecoveryDialog({ editor, dialog, setDialog }: CloseContext): void {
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

// A discard still in flight keeps the dialog; only a failed one may be dismissed.
function dismissFailedDiscard({ editor, setDialog }: CloseContext, discard: Discard): void {
  if (!discard.failed) return;
  editor?.draft.abandonPersisted(discard.token);
  setDialog(null);
}

function startDiscard({ editor, dialog, setDialog, locale }: CloseContext): boolean {
  const restore =
    editor && dialog ? abandonedSaveRestorePatch(editor, dialog, locale ?? "en") : null;
  if (!editor || !dialog?.submission || !restore) return false;
  editor.draft.apply(restore);
  setDialog({
    ...dialog,
    submission: {
      ...dialog.submission,
      discard: { token: crypto.randomUUID(), armed: false, failed: false },
    },
  });
  return true;
}

// Closing an abandoned save restores the pre-edit draft through a guarded
// compensating write; recovery dialogs never wrote anything, so they restore
// nothing. After possible dispatch the cancel is only intent until that write
// is confirmed against the then-current state.
export function closeOverviewDialog(context: CloseContext): void {
  const { dialog, recoveryReason, setDialog } = context;
  if (dialog?.submission?.discard) {
    dismissFailedDiscard(context, dialog.submission.discard);
    return;
  }
  if (recoveryReason) {
    closeRecoveryDialog(context);
    return;
  }
  if (!startDiscard(context)) setDialog(null);
}
