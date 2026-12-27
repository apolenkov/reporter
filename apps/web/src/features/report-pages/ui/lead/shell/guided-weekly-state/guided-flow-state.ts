import type { PlanVerdict } from "../../../../../report-sections";
import type { CarryCandidate, GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import { workSignature } from "../overview-record-state/overview-undo";
import type { BatchStatus } from "../overview-week-actions/guided-weekly-paste";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

interface Refusal {
  readonly sequence: number;
  readonly before: string | null;
}

/**
 * A row whose answer the server has not confirmed. The draft may already hold the
 * change, so the row is kept as it was: it leaves only with a confirmed save.
 */
interface HeldAnswer {
  readonly candidate: CarryCandidate;
  // Null while writing. Either a retry receipt or a fresh server read can release it.
  readonly refusedAt: Refusal | null;
}

/** The work a shared answer stopped at, and why. */
interface StoppedBatch {
  readonly stableId: string;
  readonly text: string;
  readonly reason: string;
}

export interface ReportFlowState {
  readonly reportId: string;
  readonly chosenStep: GuidedWeeklyStep | null;
  readonly keptNextIds: ReadonlySet<string>;
  readonly pasteStatusByKey: Readonly<Record<string, BatchStatus>>;
  // Rows the lead marked to receive one shared answer.
  readonly selectedIds: ReadonlySet<string>;
  readonly heldAnswers: ReadonlyMap<string, HeldAnswer>;
  readonly stoppedBatch: StoppedBatch | null;
}

type StatePatch = (current: ReportFlowState) => Partial<ReportFlowState>;

export type FlowUpdate = (reportId: string, patch: StatePatch) => void;

export function emptyFlowState(reportId: string): ReportFlowState {
  return {
    reportId,
    chosenStep: null,
    keptNextIds: new Set(),
    pasteStatusByKey: {},
    selectedIds: new Set(),
    heldAnswers: new Map(),
    stoppedBatch: null,
  };
}

export function withIds(
  prev: ReadonlySet<string>,
  ids: readonly string[],
  keep: boolean,
): ReadonlySet<string> {
  const next = new Set(prev);
  for (const id of ids) {
    if (keep) next.add(id);
    else next.delete(id);
  }
  return next;
}

export const receiptSequence = (editor: ReadyEditor | null): number =>
  editor?.draft.lastSaveReceipt?.sequence ?? 0;

export function answerStarted(candidate: CarryCandidate): StatePatch {
  return (current) => ({
    heldAnswers: new Map(current.heldAnswers).set(candidate.stableId, {
      candidate,
      refusedAt: null,
    }),
    stoppedBatch: null,
  });
}

interface FinishedAnswer {
  readonly candidate: CarryCandidate;
  readonly verdict: PlanVerdict;
  /** Null after a confirmed save. */
  readonly refusedAt: Refusal | null;
}

export function answerFinished({ candidate, verdict, refusedAt }: FinishedAnswer): StatePatch {
  const { stableId } = candidate;
  return (current) => {
    const heldAnswers = new Map(current.heldAnswers);
    if (refusedAt === null) heldAnswers.delete(stableId);
    else heldAnswers.set(stableId, { candidate, refusedAt });
    return {
      heldAnswers,
      // A plan kept for next week asks again unless this answer is remembered; a
      // refused one is remembered too, as a repeated save may still store it.
      keptNextIds: withIds(current.keptNextIds, verdict === "next" ? [stableId] : [], true),
      selectedIds: withIds(current.selectedIds, refusedAt === null ? [stableId] : [], false),
    };
  };
}

export function answerSignature(editor: ReadyEditor | null, stableId: string): string | null {
  return editor ? workSignature(editor.draft.section, { kind: "item", stableId }) : null;
}

// A command can commit without returning a reply or producing a draft receipt.
// Only a clean read of this work can supersede the refusal in that case.
function confirmed(editor: ReadyEditor, stableId: string, refusal: Refusal): boolean {
  if (receiptSequence(editor) !== refusal.sequence) return true;
  const { dirty, saveRecovery, autosave } = editor.draft;
  if (dirty || saveRecovery || autosave.isInFlight || editor.outcomes.pending) return false;
  return refusal.before !== null && refusal.before !== answerSignature(editor, stableId);
}

export function releaseConfirmed(
  state: ReportFlowState,
  editor: ReadyEditor | null,
): ReportFlowState {
  if (!editor || state.heldAnswers.size === 0) return state;
  const released = [...state.heldAnswers]
    .filter(([id, { refusedAt }]) => refusedAt && confirmed(editor, id, refusedAt))
    .map(([id]) => id);
  if (released.length === 0) return state;
  const heldAnswers = new Map(state.heldAnswers);
  for (const id of released) heldAnswers.delete(id);
  return {
    ...state,
    heldAnswers,
    selectedIds: withIds(state.selectedIds, released, false),
    stoppedBatch:
      state.stoppedBatch && released.includes(state.stoppedBatch.stableId)
        ? null
        : state.stoppedBatch,
  };
}

export function writingIds(state: ReportFlowState): ReadonlySet<string> {
  const writing = [...state.heldAnswers].filter(([, { refusedAt }]) => refusedAt === null);
  return new Set(writing.map(([stableId]) => stableId));
}
