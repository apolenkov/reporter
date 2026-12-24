import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { type DraftPatch, matchesCreatedRecord } from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import {
  type OverviewRecordState,
  type OverviewRecordSubmission,
  type SetOverviewRecord,
  updateRecordAttempt,
} from "./overview-record-state";

type SaveResult = Awaited<ReturnType<ReadyEditor["draft"]["savePersisted"]>>;

interface RetainUnsentRecordOptions {
  readonly result: SaveResult;
  readonly locale?: AppLocale | undefined;
}

export function retainUnsentRecord(
  setState: SetOverviewRecord,
  originalToken: string,
  { result, locale = "en" }: RetainUnsentRecordOptions,
): void {
  const t = createTranslatorFor(locale, "leadErrors");
  if (result.status === "accepted") return;
  if (result.status === "obsolete") {
    updateRecordAttempt(setState, originalToken, (current, submission) => ({
      ...current,
      submission: { ...submission, phase: "unresolved" },
    }));
    return;
  }
  updateRecordAttempt(setState, originalToken, (current, submission) => ({
    ...current,
    message:
      submission.discard?.token === result.token
        ? t("overview.cancelDidNotStart")
        : t("overview.saveDidNotStart"),
    submission:
      submission.discard?.token === result.token
        ? {
            ...submission,
            discard: { ...submission.discard, armed: false, notSent: true },
          }
        : { ...submission, phase: "not-sent" },
  }));
}

// Undoes the local change of one attempt: restore the earlier row, or drop the new one.
export function compensationPatch(
  reportSectionId: string,
  { record, before }: OverviewRecordSubmission,
): DraftPatch {
  return before
    ? { kind: "replace-created-record", reportSectionId, previous: record, record: before }
    : { kind: "discard-created-record", reportSectionId, record };
}

// An engine-owned dispatched attempt always retains recovery until its exact
// receipt. A dropped queue entry has neither: restore only its unchanged local
// lineage, then release the barrier after the restored draft is observed.
export function discardUnsentRecord(
  editor: ReadyEditor,
  state: OverviewRecordState,
  setState: SetOverviewRecord,
): void {
  const submission = state.submission;
  if (!submission || editor.draft.saveRecovery?.token === submission.token) return;
  if (
    (submission.before && matchesCreatedRecord(editor.draft.section, submission.before)) ||
    !matchesCreatedRecord(editor.draft.section, submission.record)
  ) {
    editor.draft.abandonPersisted(submission.token);
    updateRecordAttempt(setState, submission.token, (current, active) =>
      active.cancelRequested ? null : { ...current, submission: null },
    );
    return;
  }
  editor.draft.apply(compensationPatch(state.reportSectionId, submission));
  if (submission.phase !== "restoring")
    updateRecordAttempt(setState, submission.token, (current, active) => ({
      ...current,
      submission: { ...active, phase: "restoring" },
    }));
}
