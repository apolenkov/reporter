import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { matchesCreatedRecord } from "../../../../../report-sections";
import {
  type OverviewRecordState,
  type SetOverviewRecord,
  updateRecordAttempt,
} from "../overview-record-state/overview-record-state";
import {
  compensationPatch,
  retainUnsentRecord,
} from "../overview-record-state/overview-record-unsent";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import {
  recordAcknowledged,
  recordIsAbsent,
  removalAcknowledged,
} from "./overview-record-confirmation";

function retainDiscardError(
  state: OverviewRecordState,
  setState: SetOverviewRecord,
  message: string,
): void {
  if (state.submission)
    updateRecordAttempt(setState, state.submission.token, (current) =>
      current.message === message ? current : { ...current, message },
    );
}

interface DiscardContext {
  readonly editor: ReadyEditor;
  readonly state: OverviewRecordState;
  readonly setState: SetOverviewRecord;
  readonly started: { current: { readonly token: string } | null };
  readonly locale: AppLocale;
}

type RecordSubmission = NonNullable<OverviewRecordState["submission"]>;

// A newer row owns this identity. Leave it intact and let the lead close
// the composer after reading why the cancellation could not be applied.
function stopDivergedDiscard(
  { editor, setState, locale }: DiscardContext,
  submission: RecordSubmission,
) {
  editor.draft.abandonPersisted(submission.discard?.token ?? submission.token);
  updateRecordAttempt(setState, submission.token, (current, active) => ({
    ...current,
    message: createTranslatorFor(locale, "leadErrors")("overview.recordChangedClosing"),
    submission: { ...active, phase: "diverged" },
  }));
}

function unsettledOriginalMessage(phase: string, locale: AppLocale): string {
  const t = createTranslatorFor(locale, "leadErrors");
  return phase === "ambiguous"
    ? t("overview.cancelNotConfirmed")
    : t("overview.originalSaveNeedsReconciliation");
}

function settleRecordOriginal({ editor, state, setState, locale }: DiscardContext): boolean {
  const submission = state.submission;
  const recovery = editor.draft.saveRecovery;
  if (!submission || !recovery) return false;
  if (recovery.token !== submission.token) return true;
  if (recovery.phase === "pending" || recovery.pendingTransports > 0) return true;
  if (recovery.phase === "ambiguous" && !submission.cancelRetried) {
    updateRecordAttempt(setState, submission.token, (current, active) => ({
      ...current,
      submission: { ...active, cancelRetried: true },
    }));
    editor.draft.retrySameAttempt?.(submission.token);
    return true;
  }
  retainDiscardError(state, setState, unsettledOriginalMessage(recovery.phase, locale));
  return true;
}

function applyRecordCompensation(context: DiscardContext): void {
  const { editor, state, setState } = context;
  const submission = state.submission;
  if (!submission) return;
  if (!recordAcknowledged(editor, state, { record: submission.record, token: submission.token })) {
    if (editor.draft.lastSaveReceipt?.attemptToken === submission.token)
      stopDivergedDiscard(context, submission);
    return;
  }
  editor.draft.apply(compensationPatch(state.reportSectionId, submission));
  const token = crypto.randomUUID();
  updateRecordAttempt(setState, submission.token, (current, active) => ({
    ...current,
    message: null,
    submission: { ...active, discard: { token, armed: false } },
  }));
}

function armCompensation(context: DiscardContext): void {
  const { editor, state, setState, started, locale } = context;
  const submission = state.submission;
  const discard = submission?.discard;
  if (!submission || !discard) return;
  const matches = submission.before
    ? matchesCreatedRecord(editor.draft.section, submission.before)
    : recordIsAbsent(editor, submission.record);
  if (!matches) {
    stopDivergedDiscard(context, submission);
    return;
  }
  const ticket = { token: discard.token };
  if (started.current?.token === ticket.token) return;
  started.current = ticket;
  updateRecordAttempt(setState, submission.token, (current, active) => ({
    ...current,
    submission: { ...active, discard: { ...discard, armed: true } },
  }));
  queueMicrotask(() => {
    if (started.current === ticket)
      void editor.draft.savePersisted(ticket.token).then((result) => {
        if (started.current !== ticket) return;
        // A dropped queue entry must be armable by the next explicit Save.
        // Dispatched uncertain attempts keep their engine-owned recovery.
        if (result.status === "superseded" || result.status === "failed") started.current = null;
        retainUnsentRecord(setState, submission.token, { result, locale });
      });
  });
}

// An unconfirmed cancel write keeps its error on the composer.
function retainUnsettledCancel(
  { editor, state, setState, locale }: DiscardContext,
  token: string,
): boolean {
  const recovery = editor.draft.saveRecovery;
  if (recovery?.token !== token || recovery.phase === "pending") return false;
  const t = createTranslatorFor(locale, "leadErrors");
  retainDiscardError(
    state,
    setState,
    recovery.phase === "ambiguous"
      ? t("overview.cancelNotConfirmedOnly")
      : t("overview.cancelNeedsReconciliation"),
  );
  return true;
}

function compensationConfirmed(
  { editor, state }: DiscardContext,
  submission: RecordSubmission,
  token: string,
): boolean {
  return submission.before
    ? recordAcknowledged(editor, state, { record: submission.before, token })
    : removalAcknowledged(editor, state, { record: submission.record, token });
}

function driveCompensation(context: DiscardContext): void {
  const { state, setState, started } = context;
  const submission = state.submission;
  const discard = submission?.discard;
  if (!submission || !discard || discard.notSent) return;
  if (!discard.armed) {
    armCompensation(context);
    return;
  }
  if (retainUnsettledCancel(context, discard.token)) return;
  if (compensationConfirmed(context, submission, discard.token)) {
    started.current = null;
    updateRecordAttempt(setState, submission.token, () => null);
  }
}

export function driveRecordDiscard(context: DiscardContext): void {
  if (context.state.submission?.discard) {
    driveCompensation(context);
    return;
  }
  if (!settleRecordOriginal(context)) applyRecordCompensation(context);
}
