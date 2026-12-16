import type {
  DecisionInput,
  RiskComposerProps,
  RiskInput,
  StatusOverviewModel,
  StatusOverviewRecordSlot,
} from "../../../../../report-sections";
import {
  StatusOverviewInlineDecisionForm,
  StatusOverviewInlineRiskForm,
  useInlineEditUnloadGuard,
} from "../../../../../report-sections/client";
import {
  isRecordInputEdited,
  type OverviewRecordState,
} from "../overview-record-state/overview-record-state";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import {
  canCloseSubmittedRecord,
  holdsUnresolvedAttempt,
  overviewRecordEligibleStages,
  overviewRecordScopeReason,
} from "./overview-record-context";
interface RecordActions {
  readonly state: OverviewRecordState | null;
  readonly submit: () => void;
  readonly close: () => void;
  readonly switchKind?: () => void;
  readonly changeRisk: (value: RiskInput) => void;
  readonly changeDecision: (value: DecisionInput) => void;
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

function saveRecoveryMessage(needsReconciliation: boolean, retry: boolean): string | null {
  if (needsReconciliation)
    return "This save needs reconciliation. Keep a copy of your input and reload the report before saving again.";
  if (retry)
    return "The save is not confirmed. Save retries the original request; your later changes stay here.";
  return null;
}

function recordMessage({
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
}): string | null {
  if (diverged) return message;
  if (detached)
    return "This input cannot be saved from this editor. Closing it does not undo an earlier save, which may still finish. Check the report before creating another record.";
  if (unresolved)
    return "The save is not resolved and the report is not editable. Your input is kept here; this editor stays open until the save is resolved. Reload the report if the save needs reconciliation.";
  return blocked ?? message ?? recoveryMessage;
}

function recordSaveProgress(editor: ReadyEditor | null, state: OverviewRecordState) {
  const submission = state.submission;
  const token = submission?.discard?.token ?? submission?.token;
  const recovery = editor?.draft.saveRecovery;
  const matchingRecovery = recovery?.token === token ? recovery : null;
  const notSent = submission?.discard?.notSent === true;
  const pending = recordPending(editor, submission, matchingRecovery);
  const retry = notSent || matchingRecovery?.phase === "ambiguous";
  const recoveryMessage = saveRecoveryMessage(matchingRecovery?.phase === "reconciliation", retry);
  return { pending, retry, recoveryMessage };
}

function recordView(
  editor: ReadyEditor | null,
  state: OverviewRecordState,
  blocked: string | null,
): RiskComposerProps["view"] {
  const { pending, retry, recoveryMessage } = recordSaveProgress(editor, state);
  const detached = canCloseSubmittedRecord(editor, state);
  const unresolved =
    (!editor || editor.view.viewModel.isReadOnly) &&
    state.submission !== null &&
    holdsUnresolvedAttempt(editor, state.submission);
  return {
    defaultDetailsOpen: true,
    compactContext: true,
    eligibleStages: overviewRecordEligibleStages(editor, state),
    authorName: editor?.draft.section.authorName ?? "Unavailable",
    errors: state.errors,
    message: recordMessage({
      diverged: state.submission?.phase === "diverged",
      detached,
      unresolved,
      message: state.message,
      blocked,
      recoveryMessage,
    }),
    cancelLabel: detached ? "Close editor" : "Cancel",
    dirty: isRecordInputEdited(state),
    pending: !blocked && !detached && pending,
    canSubmit: !blocked && !detached && !pending && (!state.submission || retry),
  };
}

function recordComposerHeading(state: OverviewRecordState): string {
  if (state.baseline !== null) return `Edit ${state.kind}`;
  return state.kind === "risk" ? "New risk" : "New decision";
}

function singleProductStage(
  state: OverviewRecordState,
  eligibleStages: readonly string[],
): string | undefined {
  if (state.parent.kind !== "product") return undefined;
  if (eligibleStages.length !== 1 || state.value.stageNames.length !== 1) return undefined;
  return state.value.stageNames[0];
}

function RecordComposer({
  record,
  state,
  view,
}: {
  readonly record: RecordActions;
  readonly state: OverviewRecordState;
  readonly view: RiskComposerProps["view"];
}) {
  useInlineEditUnloadGuard(view.dirty);
  const common = { view, onSubmit: record.submit, onCancel: record.close };
  const heading = recordComposerHeading(state);
  const singleStage = singleProductStage(state, view.eligibleStages);
  const canSwitch = Boolean(record.switchKind && !state.submission && !state.baseline);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold uppercase tracking-[0.06em] text-[var(--color-foreground)]">
            {heading}
          </span>
          <span className="text-[var(--color-muted-foreground)]">· {state.parent.name}</span>
          {singleStage ? (
            <span className="rounded bg-[var(--color-surface-muted)] px-1.5 py-0.5 text-[var(--color-muted-foreground)]">
              {singleStage}
            </span>
          ) : null}
        </div>
        {canSwitch ? (
          <button
            type="button"
            onClick={record.switchKind}
            className="text-xs font-medium text-[var(--color-primary)] underline underline-offset-2"
          >
            Switch to {state.kind === "risk" ? "decision" : "risk"}
          </button>
        ) : null}
      </div>
      {state.kind === "risk" ? (
        <StatusOverviewInlineRiskForm
          {...common}
          target={{ kind: "risk", parent: state.parent }}
          value={state.value}
          onChange={record.changeRisk}
        />
      ) : (
        <StatusOverviewInlineDecisionForm
          {...common}
          target={{ kind: "decision", parent: state.parent }}
          value={state.value}
          onChange={record.changeDecision}
        />
      )}
    </div>
  );
}

export function overviewRecordPresentation(
  editor: ReadyEditor | null,
  model: StatusOverviewModel,
  record: RecordActions,
): { slot: StatusOverviewRecordSlot | undefined; recovery: React.ReactNode } {
  const state = record.state;
  if (!state) return { slot: undefined, recovery: null };
  const unit = model.units.find(
    (candidate) =>
      candidate.kind === state.parent.kind &&
      candidate.id === state.parent.id &&
      !candidate.historical,
  );
  const blocked =
    overviewRecordScopeReason(editor, state) ??
    (unit ? null : "This reporting unit is no longer available. Your input is retained.");
  const content = (
    <RecordComposer record={record} state={state} view={recordView(editor, state, blocked)} />
  );
  return unit && !blocked
    ? { slot: { unitKey: unit.key, content }, recovery: null }
    : { slot: undefined, recovery: content };
}
