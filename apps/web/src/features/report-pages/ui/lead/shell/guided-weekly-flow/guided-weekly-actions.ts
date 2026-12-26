import { toast } from "sonner";

import type { AppTranslator } from "../../../../../../i18n/provider";
import type { StatusOverviewCreateTarget } from "../../../../../report-sections";
import { buildPastedWeekItems } from "../guided-weekly-state/guided-weekly-carry-support";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type {
  OverviewCommitChange,
  OverviewUndoWrite,
} from "../use-overview-record-editor/use-overview-undo";
import type { CarryCandidate, CarryDestination, CarryTally } from "./guided-weekly-model";
import {
  buildCarryApplyPatches,
  type CarryFailure,
  type CarryFailureReason,
} from "./guided-weekly-patches";

const WEEK_ITEMS_PATCH_KIND = "week-items" as const;
const PRIOR_PLAN_SOURCE = "prior-plan" as const;

export interface CarryPlacement {
  readonly candidate: CarryCandidate;
  readonly destination: CarryDestination;
  readonly pauseReason?: string | null | undefined;
}

export type CarryApplyResult =
  | {
      readonly status: "saved";
      readonly stableIds: readonly string[];
      readonly count: number;
      readonly failures: readonly CarryFailure[];
    }
  | { readonly status: "unapplied"; readonly failures: readonly CarryFailure[] }
  | { readonly status: "nothing" }
  | { readonly status: "missing-reason"; readonly stableId: string }
  | { readonly status: "failed" };

function carryFailureReasonLabel(
  reason: CarryFailureReason,
  t: AppTranslator<"leadPeriod">,
): string {
  if (reason === "exists") return t("guided.applyFailureExists");
  if (reason === "stage") return t("guided.applyFailureStage");
  return t("guided.applyFailureMove");
}

export function carryFailureMessage(
  failures: readonly CarryFailure[],
  t: AppTranslator<"leadPeriod">,
): string {
  const details = failures
    .map((failure) =>
      t("guided.applyFailureRow", {
        text: failure.text,
        reason: carryFailureReasonLabel(failure.reason, t),
      }),
    )
    .join("; ");
  return t("guided.applyFailures", { details });
}

interface CarryApplyRequest {
  readonly editor: ReadyEditor;
  readonly placements: readonly CarryPlacement[];
  readonly commitBatch: (change: OverviewCommitChange) => Promise<boolean>;
  readonly onRecordCarried: (ids: readonly string[]) => void;
  readonly t: AppTranslator<"leadPeriod">;
  readonly locale?: "en" | "ru" | undefined;
}

// The outcome of an apply that has nothing to write; null when there is a write.
function unwrittenResult(
  built: ReturnType<typeof buildCarryApplyPatches>,
): CarryApplyResult | null {
  if (built.missingReasonId !== null)
    return { status: "missing-reason", stableId: built.missingReasonId };
  if (built.appliedCount > 0 && built.patches.length > 0) return null;
  if (built.failures.length > 0) return { status: "unapplied", failures: built.failures };
  return { status: "nothing" };
}

export async function executeCarryApply(request: CarryApplyRequest): Promise<CarryApplyResult> {
  const { editor, placements, commitBatch, onRecordCarried, t, locale = "en" } = request;
  const built = buildCarryApplyPatches(editor, placements, locale);
  const unwritten = unwrittenResult(built);
  if (unwritten) return unwritten;
  const saved = await commitBatch({
    section: editor.draft.section,
    target: { kind: "batch", stableId: "carry:apply" },
    patch: { kind: "patch-sequence", patches: built.patches },
    message: t("guided.carryApplied", { count: built.appliedCount }),
  });
  if (!saved) return { status: "failed" };
  onRecordCarried(built.appliedStableIds);
  return {
    status: "saved",
    stableIds: built.appliedStableIds,
    count: built.appliedCount,
    failures: built.failures,
  };
}

export function destinationChoice(
  candidate: CarryCandidate,
  choices: Readonly<Record<string, CarryDestination>>,
): CarryDestination | null {
  if (candidate.source === PRIOR_PLAN_SOURCE) return null;
  return choices[candidate.stableId] ?? candidate.storedDestination;
}

function isEditableDestinationRow(candidate: CarryCandidate): boolean {
  return candidate.source !== PRIOR_PLAN_SOURCE && candidate.batchEligible;
}

// A row whose destination the lead (or one shared decision) can still set:
// prior-plan rows answer a verdict instead, stored rows already sit somewhere.
export function awaitsDestinationRow(candidate: CarryCandidate): boolean {
  return isEditableDestinationRow(candidate) && candidate.storedDestination === null;
}

export function isAwaitingDecision(candidate: CarryCandidate): boolean {
  if (candidate.source === PRIOR_PLAN_SOURCE) return true;
  return candidate.storedDestination === null;
}

export function isImmediatePredecessorAwaiting(candidate: CarryCandidate): boolean {
  if (candidate.source === "open-work") return false;
  if (candidate.source === PRIOR_PLAN_SOURCE) return true;
  return candidate.storedDestination === null;
}

export function tallyOf(
  candidates: readonly CarryCandidate[],
  choices: Readonly<Record<string, CarryDestination>>,
): { readonly tally: CarryTally; readonly pendingCount: number } {
  const pending = candidates.flatMap((candidate) => {
    if (!isEditableDestinationRow(candidate)) return [];
    const choice = destinationChoice(candidate, choices);
    return choice !== null && choice !== candidate.storedDestination ? [choice] : [];
  });
  return {
    tally: {
      current: pending.filter((choice) => choice === "current").length,
      next: pending.filter((choice) => choice === "next").length,
      pause: pending.filter((choice) => choice === "pause").length,
    },
    pendingCount: pending.length,
  };
}

export function pendingPlacements(
  candidates: readonly CarryCandidate[],
  choices: Readonly<Record<string, CarryDestination>>,
  pauseReasons: Readonly<Record<string, string>>,
): readonly CarryPlacement[] {
  return candidates.flatMap((candidate) => {
    if (!isEditableDestinationRow(candidate)) return [];
    const destination = destinationChoice(candidate, choices);
    if (destination === null || destination === candidate.storedDestination) return [];
    return [
      {
        candidate,
        destination,
        pauseReason: pauseReasons[candidate.stableId] ?? null,
      },
    ];
  });
}

function pasteSummaryMessage(
  rawCount: number,
  addedCount: number,
  t: AppTranslator<"leadPeriod">,
): string {
  const skipped = Math.max(0, rawCount - addedCount);
  const skippedNote = skipped > 0 ? t("guided.pasteSkipped", { count: skipped }) : "";
  return `${t("guided.pasteSummary", { raw: rawCount, count: addedCount })}${skippedNote}`;
}

interface PasteReversal {
  readonly source: StatusOverviewCreateTarget["source"];
  readonly addedStableIds: readonly string[];
  readonly clearStatus: () => void;
}

// Removes exactly the pasted rows, unless one of them is already published.
function pasteReversal({
  source,
  addedStableIds,
  clearStatus,
}: PasteReversal): OverviewUndoWrite["reverse"] {
  const addedSet = new Set(addedStableIds);
  return (ready) => {
    const latestItems =
      source === "current"
        ? ready.view.viewModel.ownCurrentWeekItems
        : ready.view.viewModel.ownNextWeekItems;
    const locked = ready.view.viewModel.publishedLockedItemIds;
    const matched = latestItems.filter(
      (entry) => entry.stableId !== undefined && addedSet.has(entry.stableId),
    );
    if (matched.length === 0 || matched.some((entry) => entry.id && locked.has(entry.id))) {
      return null;
    }
    clearStatus();
    return {
      kind: WEEK_ITEMS_PATCH_KIND,
      week: source,
      items: latestItems.filter(
        (entry) => !(entry.stableId !== undefined && addedSet.has(entry.stableId)),
      ),
    };
  };
}

interface PasteRequest {
  readonly editor: ReadyEditor | null;
  readonly target: StatusOverviewCreateTarget;
  readonly lines: readonly string[];
  readonly rawCount: number;
  readonly pendingInput: boolean;
  readonly writeWithUndo: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly onStatus: (key: string, message: string | null) => void;
  readonly t: AppTranslator<"leadPeriod">;
  readonly locale: "en" | "ru";
}

interface PasteWrite extends PasteRequest {
  readonly editor: ReadyEditor;
  readonly key: string;
  readonly built: ReturnType<typeof buildPastedWeekItems>;
}

function pasteChange({ editor, target, key, built, onStatus, t }: PasteWrite): OverviewUndoWrite {
  return {
    section: editor.draft.section,
    target: {
      kind: "batch",
      stableId: `paste:${key}`,
      stableIds: built.addedStableIds,
      week: target.source,
    },
    patch: { kind: WEEK_ITEMS_PATCH_KIND, week: target.source, items: built.nextItems },
    message: t("guided.addedFromPaste", { count: built.addedCount }),
    reverse: pasteReversal({
      source: target.source,
      addedStableIds: built.addedStableIds,
      clearStatus: () => {
        onStatus(key, null);
      },
    }),
  };
}

export function runPasteLines(request: PasteRequest): void {
  const { editor, target, lines, rawCount, onStatus, t, locale } = request;
  if (!editor || request.pendingInput) return;
  const built = buildPastedWeekItems(editor, target, { lines, locale });
  const key = `${target.unitKind}:${target.unitId}:${target.source}`;
  if (built.error) {
    toast.error(built.error);
    onStatus(key, built.error);
    return;
  }
  void request.writeWithUndo(pasteChange({ ...request, editor, key, built })).then((saved) => {
    onStatus(
      key,
      saved ? pasteSummaryMessage(rawCount, built.addedCount, t) : t("guided.pasteSaveFailed"),
    );
  });
}

export function applyKeptIds(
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

export function applyPasteStatus(
  prev: Readonly<Record<string, string>>,
  key: string,
  message: string | null,
): Readonly<Record<string, string>> {
  if (message === null) {
    return Object.fromEntries(Object.entries(prev).filter(([name]) => name !== key));
  }
  return { ...prev, [key]: message };
}
