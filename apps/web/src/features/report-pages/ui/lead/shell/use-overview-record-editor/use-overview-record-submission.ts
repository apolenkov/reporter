import { useEffect, useRef } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { matchesCreatedRecord } from "../../../../../report-sections";
import { recordAcknowledged } from "../overview-placement-confirmation/overview-record-confirmation";
import {
  isRecordScopeDetached,
  overviewRecordScopeReason,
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
  readonly locale: AppLocale;
}

function armRecordSave({
  editor,
  state,
  setState,
  started,
  locale,
}: RecordSubmissionContext): void {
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
  started.current = ticket;
  updateRecordAttempt(setState, submission.token, (current, active) => ({
    ...current,
    submission: { ...active, phase: "saving" },
  }));
  // Wait for the patched section to reach the existing autosave engine.
  queueMicrotask(() => {
    if (started.current === ticket)
      void editor.draft.savePersisted(submission.token).then((result) => {
        if (started.current === ticket)
          retainUnsentRecord(setState, submission.token, result, locale);
      });
  });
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

function driveLocalRecord({
  editor,
  state,
  setState,
  started,
  locale,
}: RecordSubmissionContext): void {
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
  if (submission.phase === "patched") armRecordSave({ editor, state, setState, started, locale });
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
    // A transient read failure must not orphan the engine's existing attempt.
    if (!editor || overviewRecordScopeReason(editor, state, locale)) return;
    const submission = state.submission;
    if (!submission) return;
    if (submission.phase === "unresolved" || submission.phase === "diverged") return;
    if (submission.phase !== "saving") {
      driveLocalRecord({ editor, state, setState, started, locale });
      return;
    }
    if (submission.cancelRequested) {
      driveRecordDiscard({ editor, state, setState, started, locale });
      return;
    }
    if (recordAcknowledged(editor, state, submission.record, submission.token)) {
      started.current = null;
      const entry = submission.record.entry;
      const needsDetails =
        !entry.impact || (submission.record.kind === "risk" && !submission.record.entry.mitigation);
      toast.success(needsDetails ? t("overview.savedDraftNeedsDetails") : t("overview.draftSaved"));
      finishRecordSave(state, setState, locale);
    }
  }, [editor, locale, setState, state, t]);
}
