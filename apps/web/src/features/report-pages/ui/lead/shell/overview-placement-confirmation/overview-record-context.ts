import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { ownedStagesForProject, type RiskComposerProps } from "../../../../../report-sections";
import {
  prepareContextualDecision,
  prepareContextualRisk,
} from "../overview-active-record/overview-contextual-records";
import {
  isRecordInputEdited,
  type OverviewRecordState,
  type OverviewRecordSubmission,
} from "../overview-record-state/overview-record-state";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

export function isRecordScopeDetached(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
): boolean {
  return (
    !!editor &&
    (editor.generation !== state.generation ||
      editor.draft.receiptScope !== state.receiptScope ||
      editor.draft.section.reportSectionId !== state.reportSectionId)
  );
}

export function overviewRecordScopeReason(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
  locale: AppLocale = "en",
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (!editor || editor.view.viewModel.isReadOnly) return t("overview.reportNotEditableInputHere");
  if (isRecordScopeDetached(editor, state)) return t("overview.draftChangedRetained");
  return null;
}

// The engine keeps a save barrier until an attempt's exact receipt or an explicit
// abandon, and only an editable composer can drive that release. A read-only
// composer therefore stays open while one of its attempts is unresolved.
function holdsUnresolvedAttempt(
  editor: ReadyEditor | null,
  submission: OverviewRecordSubmission,
): boolean {
  if (
    submission.phase === "not-sent" ||
    submission.phase === "restoring" ||
    submission.discard?.notSent === true
  )
    return true;
  const recovery = editor?.draft.saveRecovery;
  return (
    !!recovery &&
    (recovery.token === submission.token || recovery.token === submission.discard?.token)
  );
}

export function canCloseSubmittedRecord(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
): boolean {
  const submission = state.submission;
  if (!submission) return false;
  if (
    isRecordScopeDetached(editor, state) ||
    submission.phase === "unresolved" ||
    submission.phase === "diverged"
  )
    return true;
  return (
    !!editor &&
    editor.view.viewModel.isReadOnly &&
    !editor.draft.autosave.isInFlight &&
    (editor.draft.saveRecovery?.pendingTransports ?? 0) === 0 &&
    editor.draft.saveRecovery?.phase !== "pending" &&
    !holdsUnresolvedAttempt(editor, submission)
  );
}

function overviewRecordEligibleStages(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
): readonly string[] {
  return editor && state.parent.kind === "product"
    ? ownedStagesForProject(editor.draft.section, state.parent.id)
    : [];
}

function contextualRecordContext(editor: ReadyEditor, state: OverviewRecordState) {
  const section = editor.draft.section;
  const products = editor.view.viewModel.products.filter((product) =>
    section.projects.some((assigned) => assigned.projectId === product.id),
  );
  return {
    parent: state.parent,
    identity: state.identity,
    eligibleStages: overviewRecordEligibleStages(editor, state),
    eligibleParents: [
      ...products.map((product) => ({
        kind: "product" as const,
        id: product.id,
        name: product.name,
        product,
      })),
      ...section.activities.map((activity) => ({
        kind: "activity" as const,
        id: activity.activityId,
        name: activity.activityName,
      })),
    ],
  };
}

type PreparedRecord =
  | { readonly ok: true; readonly record: OverviewRecordSubmission["record"] }
  | { readonly ok: false; readonly errors: Readonly<Record<string, string>> };

export function prepareOverviewRecord(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
  locale: AppLocale = "en",
): PreparedRecord {
  const reason = overviewRecordScopeReason(editor, state, locale);
  if (reason || !editor)
    return {
      ok: false,
      errors: {
        context: reason ?? createTranslatorFor(locale, "leadErrors")("overview.editorUnavailable"),
      },
    };
  const context = contextualRecordContext(editor, state);
  if (state.kind === "risk") {
    const result = prepareContextualRisk({ ...context, input: state.value }, locale);
    return result.ok ? { ok: true, record: { kind: "risk", entry: result.record } } : result;
  }
  const result = prepareContextualDecision(
    {
      ...context,
      input: state.value,
      authorName: editor.draft.section.authorName,
    },
    locale,
  );
  return result.ok ? { ok: true, record: { kind: "decision", entry: result.record } } : result;
}

function recordPending(
  editor: ReadyEditor | null,
  submission: OverviewRecordState["submission"],
  recovery: ReadyEditor["draft"]["saveRecovery"] | undefined,
) {
  if (!submission || submission.discard?.notSent) return false;
  return (
    submission.phase !== "saving" ||
    (recovery?.pendingTransports ?? 0) > 0 ||
    recovery?.phase === "pending" ||
    editor?.draft.autosave.isInFlight === true
  );
}

function saveRecoveryMessage(
  needsReconciliation: boolean,
  retry: boolean,
  locale: AppLocale,
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (needsReconciliation) return t("overview.saveNeedsReconciliation");
  if (retry) return t("overview.saveNotConfirmed");
  return null;
}

function recordMessage(
  {
    diverged,
    detached,
    unresolved,
    message,
    blocked,
    recoveryMessage,
  }: {
    readonly diverged: boolean;
    readonly detached: boolean;
    readonly unresolved: boolean;
    readonly message: string | null;
    readonly blocked: string | null;
    readonly recoveryMessage: string | null;
  },
  locale: AppLocale,
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (diverged) return message;
  if (detached) return t("overview.inputCannotSaveDetached");
  if (unresolved) return t("overview.saveUnresolved");
  return blocked ?? message ?? recoveryMessage;
}

function recordSaveProgress(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
  locale: AppLocale,
) {
  const submission = state.submission;
  const token = submission?.discard?.token ?? submission?.token;
  const recovery = editor?.draft.saveRecovery;
  const matchingRecovery = recovery?.token === token ? recovery : null;
  const notSent = submission?.discard?.notSent === true;
  const pending = recordPending(editor, submission, matchingRecovery);
  const retry = notSent || matchingRecovery?.phase === "ambiguous";
  const recoveryMessage = saveRecoveryMessage(
    matchingRecovery?.phase === "reconciliation",
    retry,
    locale,
  );
  return { pending, retry, recoveryMessage };
}

function holdsAttemptReadOnly(editor: ReadyEditor | null, state: OverviewRecordState): boolean {
  return (
    (!editor || editor.view.viewModel.isReadOnly) &&
    state.submission !== null &&
    holdsUnresolvedAttempt(editor, state.submission)
  );
}

function composerStatus(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
  { blocked, locale }: { readonly blocked: string | null; readonly locale: AppLocale },
) {
  const { pending, retry, recoveryMessage } = recordSaveProgress(editor, state, locale);
  const detached = canCloseSubmittedRecord(editor, state);
  const message = recordMessage(
    {
      diverged: state.submission?.phase === "diverged",
      detached,
      unresolved: holdsAttemptReadOnly(editor, state),
      message: state.message,
      blocked,
      recoveryMessage,
    },
    locale,
  );
  return {
    message,
    detached,
    pending: !blocked && !detached && pending,
    canSubmit: !blocked && !detached && !pending && (!state.submission || retry),
  };
}

export function overviewRecordView(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
  status: { readonly blocked: string | null; readonly locale: AppLocale },
): RiskComposerProps["view"] {
  const errors = createTranslatorFor(status.locale, "leadErrors");
  const records = createTranslatorFor(status.locale, "leadRecords");
  const common = createTranslatorFor(status.locale, "common");
  const { message, detached, pending, canSubmit } = composerStatus(editor, state, status);
  return {
    defaultDetailsOpen: true,
    compactContext: true,
    eligibleStages: overviewRecordEligibleStages(editor, state),
    authorName: editor?.draft.section.authorName ?? errors("overview.unavailable"),
    errors: state.errors,
    message,
    cancelLabel: detached ? records("overview.record.closeEditor") : common("actions.cancel"),
    dirty: isRecordInputEdited(state),
    pending,
    canSubmit,
  };
}
