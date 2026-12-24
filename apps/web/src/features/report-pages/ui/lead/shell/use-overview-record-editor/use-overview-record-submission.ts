import { useEffect, useRef } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { matchesCreatedRecord } from "../../../../../report-sections";
import { recordAcknowledged } from "../overview-placement-confirmation/overview-record-confirmation";
import {
  isRecordScopeDetached,
  overviewRecordScopeReason,
  prepareOverviewRecord,
} from "../overview-placement-confirmation/overview-record-context";
import { driveRecordDiscard } from "../overview-placement-confirmation/overview-record-discard";
import {
  type OverviewRecordState,
  type SetOverviewRecord,
  updateRecordAttempt,
} from "../overview-record-state/overview-record-state";
import {
  discardUnsentRecord,
  retainUnsentRecord,
} from "../overview-record-state/overview-record-unsent";
import { retryOriginalSave } from "../overview-record-state/overview-save-retry";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

interface Ticket {
  readonly token: string;
}

function patchPreparedRecord(
  editor: ReadyEditor,
  state: OverviewRecordState,
  setState: SetOverviewRecord,
): void {
  const submission = state.submission;
  if (!submission) return;
  editor.draft.apply(
    submission.before
      ? {
          kind: "replace-created-record",
          reportSectionId: state.reportSectionId,
          record: submission.record,
          previous: submission.before,
        }
      : {
          kind: "create-record",
          reportSectionId: state.reportSectionId,
          record: submission.record,
        },
  );
  updateRecordAttempt(setState, submission.token, (current, active) => ({
    ...current,
    submission: { ...active, phase: "patched" },
  }));
}

interface RecordSubmissionContext {
  readonly editor: ReadyEditor;
  readonly state: OverviewRecordState;
  readonly setState: SetOverviewRecord;
  readonly started: { current: Ticket | null };
  // Written by the hook that owns the ref; null releases the attempt.
  readonly claim: (ticket: Ticket | null) => void;
  readonly locale: AppLocale;
}

// Wait for the patched section to reach the existing autosave engine.
function savePatchedRecord(
  { editor, setState, started, locale }: RecordSubmissionContext,
  ticket: Ticket,
): void {
  queueMicrotask(() => {
    if (started.current === ticket)
      void editor.draft.savePersisted(ticket.token).then((result) => {
        if (started.current === ticket)
          retainUnsentRecord(setState, ticket.token, { result, locale });
      });
  });
}

function armRecordSave(context: RecordSubmissionContext): void {
  const { editor, state, setState, started, locale } = context;
  const submission = state.submission;
  if (!submission || started.current?.token === submission.token) return;
  if (!matchesCreatedRecord(editor.draft.section, submission.record)) {
    const message = createTranslatorFor(locale, "leadErrors")("overview.recordChangedBeforeSave");
    updateRecordAttempt(setState, submission.token, (current) => ({
      ...current,
      message,
      submission: null,
    }));
    return;
  }
  const ticket = { token: submission.token };
  context.claim(ticket);
  updateRecordAttempt(setState, submission.token, (current, active) => ({
    ...current,
    submission: { ...active, phase: "saving" },
  }));
  savePatchedRecord(context, ticket);
}

function finishRecordSave(
  state: OverviewRecordState,
  setState: SetOverviewRecord,
  locale: AppLocale,
): void {
  const submission = state.submission;
  if (!submission) return;
  updateRecordAttempt(setState, submission.token, (current, active) => {
    if (active.cancelRequested) return current;
    if (JSON.stringify(current.value) === JSON.stringify(submission.input)) return null;
    return {
      ...current,
      baseline: submission.record,
      initial: submission.input,
      submission: null,
      message: createTranslatorFor(locale, "leadErrors")("overview.submittedDraftSaved"),
    };
  });
}

function driveLocalRecord(context: RecordSubmissionContext): void {
  const { editor, state, setState } = context;
  const submission = state.submission;
  if (!submission) return;
  if (submission.phase === "prepared") {
    patchPreparedRecord(editor, state, setState);
    return;
  }
  if (
    submission.cancelRequested ||
    submission.phase === "not-sent" ||
    submission.phase === "restoring"
  ) {
    discardUnsentRecord(editor, state, setState);
    return;
  }
  if (submission.phase === "patched") armRecordSave(context);
}

function settleAcknowledgedRecord(
  { editor, state, setState, claim, locale }: RecordSubmissionContext,
  t: AppTranslator<"leadErrors">,
): void {
  const submission = state.submission;
  if (!submission) return;
  if (!recordAcknowledged(editor, state, { record: submission.record, token: submission.token }))
    return;
  claim(null);
  const entry = submission.record.entry;
  const needsDetails =
    !entry.impact || (submission.record.kind === "risk" && !submission.record.entry.mitigation);
  toast.success(needsDetails ? t("overview.savedDraftNeedsDetails") : t("overview.draftSaved"));
  finishRecordSave(state, setState, locale);
}

function driveRecordSubmission(
  context: RecordSubmissionContext,
  t: AppTranslator<"leadErrors">,
): void {
  const { editor, state, setState, started, locale } = context;
  // A transient read failure must not orphan the engine's existing attempt.
  if (overviewRecordScopeReason(editor, state, locale)) return;
  const submission = state.submission;
  if (!submission) return;
  if (submission.phase === "unresolved" || submission.phase === "diverged") return;
  if (submission.phase !== "saving") {
    driveLocalRecord(context);
    return;
  }
  if (submission.cancelRequested) {
    driveRecordDiscard({ editor, state, setState, started, locale });
    return;
  }
  settleAcknowledgedRecord(context, t);
}

export function useOverviewRecordSubmission(
  editor: ReadyEditor | null,
  state: OverviewRecordState | null,
  setState: SetOverviewRecord,
): void {
  const t = useTranslations("leadErrors");
  const locale = useAppLocale();
  const started = useRef<Ticket | null>(null);
  useEffect(
    () => () => {
      started.current = null;
    },
    [],
  );
  useEffect(() => {
    if (!state || isRecordScopeDetached(editor, state)) {
      started.current = null;
      return;
    }
    if (!editor) return;
    const claim = (ticket: Ticket | null) => {
      started.current = ticket;
    };
    driveRecordSubmission({ editor, state, setState, started, claim, locale }, t);
  }, [editor, locale, setState, state, t]);
}

interface RecordSubmitContext {
  readonly editor: ReadyEditor | null;
  readonly state: OverviewRecordState | null;
  readonly setState: SetOverviewRecord;
  readonly locale: AppLocale;
}

// A discard that never left is armed again instead of starting a new attempt.
function rearmUnsentDiscard(state: OverviewRecordState, setState: SetOverviewRecord): boolean {
  const submission = state.submission;
  const discard = submission?.discard;
  if (!submission || !discard?.notSent) return false;
  setState({
    ...state,
    message: null,
    submission: {
      ...submission,
      discard: { ...discard, notSent: false },
    },
  });
  return true;
}

function startRecordAttempt(
  editor: ReadyEditor,
  state: OverviewRecordState,
  { setState, locale }: RecordSubmitContext,
): void {
  const prepared = prepareOverviewRecord(editor, state, locale);
  if (!prepared.ok) {
    setState({ ...state, errors: prepared.errors });
    return;
  }
  setState({
    ...state,
    errors: {},
    message: null,
    submission: {
      token: crypto.randomUUID(),
      record: structuredClone(prepared.record),
      before: state.baseline,
      input: structuredClone(state.value),
      phase: "prepared",
      cancelRequested: false,
      cancelRetried: false,
      discard: null,
    },
  });
}

export function submitRecordInput(context: RecordSubmitContext): void {
  const { editor, state, setState, locale } = context;
  if (!state || !editor || overviewRecordScopeReason(editor, state, locale)) return;
  if (rearmUnsentDiscard(state, setState)) return;
  if (state.submission) {
    const setError = (message: string | null) => {
      setState((current) => (current ? { ...current, message } : current));
    };
    retryOriginalSave(
      { setError },
      editor,
      state.submission.discard?.token ?? state.submission.token,
      locale,
    );
    return;
  }
  startRecordAttempt(editor, state, context);
}
