import type { AppLocale } from "../../../../../../i18n/config";
import type { StatusOverviewModel } from "../../../../../report-sections";
import {
  awaitsDestinationRow,
  isAwaitingDecision,
  type pendingPlacements,
} from "../guided-weekly-flow/guided-weekly-actions";
import {
  type CarriedSummaryItem,
  type CarryCandidate,
  type CarryDestination,
  collectCarriedItems,
  collectCarryCandidates,
} from "../guided-weekly-flow/guided-weekly-model";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import { receiptSequence, type ReportFlowState, type UnsavedCarry } from "./guided-flow-state";

interface CarryListsInput {
  readonly editor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly openWorkItems: readonly OpenWorkRegisterItem[];
  readonly priorOpenStableIds: ReadonlySet<string> | undefined;
  readonly active: ReportFlowState;
  readonly locale: AppLocale;
}

interface CarryLists {
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly pendingCarryCount: number;
}

// The rows Step 1 still asks about and the ones it has already placed.
export function carryLists(input: CarryListsInput): CarryLists {
  const { editor, model, active } = input;
  const { all: candidates } = collectCarryCandidates(model, input.openWorkItems, {
    keptNextIds: active.keptNextIds,
    locale: input.locale,
    sectionItems: editor?.draft.section.items ?? [],
    settledIds: active.sessionCarriedIds,
  });
  // One row per record: a listed or unsaved record is not in the summary yet.
  const notCarriedYet = new Set(
    [...candidates, ...(active.unsavedCarry?.items ?? [])].map(({ stableId }) => stableId),
  );
  const carriedItems = collectCarriedItems(
    model,
    active.sessionCarriedIds,
    input.priorOpenStableIds,
  ).filter(({ stableId }) => !notCarriedYet.has(stableId));
  const pendingCarryCount = candidates.filter(isAwaitingDecision).length;
  return { candidates, carriedItems, pendingCarryCount };
}

// "Select all" marks the rows awaiting a destination and leaves paused rows to a
// decision of their own: a shared choice must not silently un-pause them.
export function markableStableIds(candidates: readonly CarryCandidate[]): readonly string[] {
  return candidates
    .filter((candidate) => awaitsDestinationRow(candidate) && candidate.workflowStatus !== "paused")
    .map((candidate) => candidate.stableId);
}

// Marked rows whose destination is still free: the targets of one shared decision.
export function markedRows(
  candidates: readonly CarryCandidate[],
  selectedIds: ReadonlySet<string>,
): readonly CarryCandidate[] {
  return candidates.filter(
    (candidate) => awaitsDestinationRow(candidate) && selectedIds.has(candidate.stableId),
  );
}

// One decision for every marked row; rows the lead did not mark keep their choice.
export function choicesForMarked(
  choices: Readonly<Record<string, CarryDestination>>,
  marked: readonly CarryCandidate[],
  destination: CarryDestination,
): Readonly<Record<string, CarryDestination>> {
  const picked = marked.map((candidate): [string, CarryDestination] => [
    candidate.stableId,
    destination,
  ]);
  return { ...choices, ...Object.fromEntries(picked) };
}

export function unsavedAttempt(
  placements: ReturnType<typeof pendingPlacements>,
  editor: ReadyEditor,
): UnsavedCarry {
  return {
    items: placements.map(({ candidate, destination, pauseReason }) => ({
      stableId: candidate.stableId,
      text: candidate.text,
      destination,
      pauseReason: pauseReason?.trim() ?? null,
    })),
    receiptSequence: receiptSequence(editor),
    failed: false,
  };
}
