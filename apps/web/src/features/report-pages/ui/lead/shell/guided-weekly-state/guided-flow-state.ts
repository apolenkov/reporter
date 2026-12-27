import type { AppTranslator } from "../../../../../../i18n/provider";
import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import {
  type CarryApplyResult,
  carryFailureMessage,
} from "../guided-weekly-flow/guided-weekly-actions";
import type { CarryDestination, GuidedWeeklyStep } from "../guided-weekly-flow/guided-weekly-model";
import type { BatchStatus } from "../overview-week-actions/guided-weekly-paste";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

interface UnsavedPlacement {
  readonly stableId: string;
  readonly text: string;
  readonly destination: CarryDestination;
  readonly pauseReason: string | null;
}

// Rows of an apply the server has not confirmed, with the last save receipt before
// it. A later receipt may belong to another save, so each row is checked in the draft.
export interface UnsavedCarry {
  readonly items: readonly UnsavedPlacement[];
  readonly receiptSequence: number;
  readonly failed: boolean;
}

export interface ReportFlowState {
  readonly reportId: string;
  readonly chosenStep: GuidedWeeklyStep | null;
  readonly keptNextIds: ReadonlySet<string>;
  readonly sessionCarriedIds: ReadonlySet<string>;
  readonly pasteStatusByKey: Readonly<Record<string, BatchStatus>>;
  readonly choices: Readonly<Record<string, CarryDestination>>;
  readonly pauseReasons: Readonly<Record<string, string>>;
  // Rows the lead marked to receive one shared decision and one shared undo.
  readonly selectedIds: ReadonlySet<string>;
  readonly carryFailureMessage: string | null;
  readonly unsavedCarry: UnsavedCarry | null;
  readonly pauseReasonsChecked: boolean;
}

export type FlowUpdate = (
  reportId: string,
  patch: (current: ReportFlowState) => Partial<ReportFlowState>,
) => void;

export function emptyFlowState(reportId: string): ReportFlowState {
  return {
    reportId,
    chosenStep: null,
    keptNextIds: new Set(),
    sessionCarriedIds: new Set(),
    pasteStatusByKey: {},
    choices: {},
    pauseReasons: {},
    selectedIds: new Set(),
    carryFailureMessage: null,
    unsavedCarry: null,
    pauseReasonsChecked: false,
  };
}

function withoutKeys<T>(record: Readonly<Record<string, T>>, ids: readonly string[]) {
  const drop = new Set(ids);
  return Object.fromEntries(Object.entries(record).filter(([key]) => !drop.has(key)));
}

export function clearAppliedChoices(
  state: ReportFlowState,
  appliedIds: readonly string[],
): Partial<ReportFlowState> {
  return {
    choices: withoutKeys(state.choices, appliedIds),
    pauseReasons: withoutKeys(state.pauseReasons, appliedIds),
    selectedIds: new Set([...state.selectedIds].filter((id) => !appliedIds.includes(id))),
  };
}

export const receiptSequence = (editor: ReadyEditor | null): number =>
  editor?.draft.lastSaveReceipt?.sequence ?? 0;

type SectionItem = ReadyEditor["draft"]["section"]["items"][number];

function isPlacedAs(row: SectionItem, placement: UnsavedPlacement): boolean {
  if (row.stableId !== placement.stableId || row.resolution != null) return false;
  if (placement.destination === "next") return row.type === "next";
  if (row.type !== "current") return false;
  if (placement.destination === "current") return true;
  return row.workflowStatus === "paused" && row.pausedReason === placement.pauseReason;
}

// Closes an unsaved apply once a later save is confirmed: the rows it stored are
// placed, the others stay on Step 1 with their choices.
export function settleStoredCarry(
  state: ReportFlowState,
  editor: ReadyEditor | null,
): ReportFlowState {
  const { unsavedCarry } = state;
  if (!editor || !unsavedCarry || unsavedCarry.receiptSequence === receiptSequence(editor)) {
    return state;
  }
  const stored = unsavedCarry.items.filter((placement) =>
    editor.draft.section.items.some((row) => isPlacedAs(row, placement)),
  );
  const storedIds = stored.map(({ stableId }) => stableId);
  return {
    ...state,
    ...clearAppliedChoices(state, storedIds),
    sessionCarriedIds: new Set([...state.sessionCarriedIds, ...storedIds]),
    unsavedCarry: null,
  };
}

// An apply on top of a refused one keeps the refused rows until they are stored.
function withEarlierItems(attempt: UnsavedCarry, earlier: UnsavedCarry | null): UnsavedCarry {
  const ids = new Set(attempt.items.map(({ stableId }) => stableId));
  const kept = (earlier?.items ?? []).filter(({ stableId }) => !ids.has(stableId));
  return { ...attempt, items: [...kept, ...attempt.items] };
}

// A lost response keeps the apply waiting for its retry, so the refusal is read
// from the draft too, not only from the finished apply.
export function unsavedCarryMessage(
  active: ReportFlowState,
  editor: ReadyEditor | null,
  t: AppTranslator<"leadPeriod">,
): string | null {
  const recovery = editor?.draft.saveRecovery;
  const refused =
    (active.unsavedCarry?.failed ?? false) || (recovery != null && recovery.phase !== "pending");
  const items = active.unsavedCarry?.items ?? [];
  if (!refused || items.length === 0) return null;
  return t("guided.carryFailed", {
    items: items.map(({ text }) => `«${shortItemLabel(text)}»`).join(", "),
  });
}

// What a finished apply leaves on Step 1: rejected rows keep their choices.
export function carryResultPatch(
  current: ReportFlowState,
  result: CarryApplyResult,
  {
    attempt,
    earlier,
    t,
  }: {
    readonly attempt: UnsavedCarry;
    readonly earlier: UnsavedCarry | null;
    readonly t: AppTranslator<"leadPeriod">;
  },
): Partial<ReportFlowState> {
  if (result.status === "failed") {
    return { unsavedCarry: { ...withEarlierItems(attempt, earlier), failed: true } };
  }
  const done = { unsavedCarry: earlier };
  if (result.status === "missing-reason") return { ...done, pauseReasonsChecked: true };
  if (result.status === "nothing") return done;
  const rejected = result.failures.length > 0 ? carryFailureMessage(result.failures, t) : null;
  if (result.status === "unapplied") return { ...done, carryFailureMessage: rejected };
  return {
    ...done,
    ...clearAppliedChoices(current, result.stableIds),
    carryFailureMessage: rejected,
  };
}
