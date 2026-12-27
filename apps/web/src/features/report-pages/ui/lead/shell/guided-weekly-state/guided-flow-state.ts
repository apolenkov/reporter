import type { PlanVerdict } from "../../../../../report-sections";
import type { CarryCandidate, GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import type { BatchStatus } from "../overview-week-actions/guided-weekly-paste";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

/**
 * A row whose answer the server has not confirmed. The draft may already hold the
 * change, so the row is kept as it was: it leaves only with a confirmed save.
 */
interface HeldAnswer {
  readonly candidate: CarryCandidate;
  // Null while the answer is being written, then the last save receipt before the
  // refusal: a later one means that the draft speaks for the row again.
  readonly refusedAt: number | null;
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
  readonly refusedAt: number | null;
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

/** The rows that must stay in sight although the draft may have moved them already. */
export function heldCandidates(
  state: ReportFlowState,
  editor: ReadyEditor | null,
): readonly CarryCandidate[] {
  const confirmed = receiptSequence(editor);
  return [...state.heldAnswers.values()]
    .filter(({ refusedAt }) => refusedAt === null || refusedAt === confirmed)
    .map(({ candidate }) => candidate);
}

export function writingIds(state: ReportFlowState): ReadonlySet<string> {
  const writing = [...state.heldAnswers].filter(([, { refusedAt }]) => refusedAt === null);
  return new Set(writing.map(([stableId]) => stableId));
}
