import type { AppLocale } from "../../../../../../i18n/config";
import type { StatusOverviewModel } from "../../../../../report-sections";
import { orderCarryRows } from "../guided-weekly-flow/carry-batch/carry-order";
import {
  type CarriedSummaryItem,
  type CarryCandidate,
  carryControl,
  collectCarriedItems,
  collectCarryCandidates,
} from "../guided-weekly-flow/guided-weekly-model";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import { type ReportFlowState, writingIds } from "./guided-flow-state";

interface CarryListsInput {
  readonly editor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly openWorkItems: readonly OpenWorkRegisterItem[];
  readonly priorOpenStableIds?: ReadonlySet<string> | undefined;
  readonly lastWeekStart?: number | undefined;
  readonly active: ReportFlowState;
  readonly locale: AppLocale;
}

interface CarryLists {
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly pendingCarryCount: number;
}

// An automatically carried work of a lost stage has no answer to give here.
const awaitsAnswer = (candidate: CarryCandidate): boolean =>
  !candidate.autoCarried || carryControl(candidate) !== "none";

// The rows Step 1 still asks about and the ones it has already answered.
export function carryLists(input: CarryListsInput): CarryLists {
  const { editor, model, active } = input;
  const open = collectCarryCandidates(model, input.openWorkItems, {
    keptNextIds: active.keptNextIds,
    locale: input.locale,
    sectionItems: editor?.draft.section.items ?? [],
    lastWeekStart: input.lastWeekStart,
  });
  const held = [...active.heldAnswers.values()].map(({ candidate }) => candidate);
  const heldIds = new Set(held.map(({ stableId }) => stableId));
  const candidates = orderCarryRows(
    [...held, ...open.filter(({ stableId }) => !heldIds.has(stableId))],
    model.units.map((unit) => unit.key),
  );
  // One row per record: a listed or unsaved record is not in the summary yet.
  const listed = new Set(candidates.map(({ stableId }) => stableId));
  return {
    candidates,
    carriedItems: collectCarriedItems(model, input.priorOpenStableIds).filter(
      ({ stableId }) => !listed.has(stableId),
    ),
    pendingCarryCount: candidates.filter(awaitsAnswer).length,
  };
}

// The first visit opens on Step 1 only for last week's work without any place yet.
export function awaitsFirstVisit(candidate: CarryCandidate): boolean {
  return candidate.source !== "open-work" && !candidate.autoCarried;
}

/** The rows a shared answer can take: every one the lead can carry. */
export function markableRows(candidates: readonly CarryCandidate[]): readonly CarryCandidate[] {
  return candidates.filter((candidate) => candidate.batchEligible);
}

/** The marked rows a shared answer takes; a row whose answer is being written is not one. */
export function markedRows(
  candidates: readonly CarryCandidate[],
  active: ReportFlowState,
): readonly CarryCandidate[] {
  const writing = writingIds(active);
  return markableRows(candidates).filter(
    ({ stableId }) => active.selectedIds.has(stableId) && !writing.has(stableId),
  );
}
