"use client";

import { useState } from "react";
import { toast } from "sonner";

import type {
  StatusOverviewCreateTarget,
  StatusOverviewItem,
  StatusOverviewModel,
} from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type {
  OverviewCommitChange,
  OverviewUndoWrite,
} from "../use-overview-record-editor/use-overview-undo";
import {
  type CarriedSummaryItem,
  type CarryCandidate,
  collectCarriedItems,
  collectCarryCandidates,
  type GuidedWeeklyStep,
} from "./guided-weekly-model";
import { buildBatchCarryWeekItems, buildPastedWeekItems } from "./guided-weekly-patches";

const WEEK_ITEMS_PATCH_KIND = "week-items" as const;

export interface GuidedWeeklyFlowHandle {
  readonly reportId: string;
  readonly step: GuidedWeeklyStep;
  readonly setStep: (step: GuidedWeeklyStep) => void;
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly carryBusy: boolean;
  readonly keptNextStableIds: ReadonlySet<string>;
  readonly pasteStatusByKey: Readonly<Record<string, string>>;
  readonly batchCarry: (
    candidates: readonly CarryCandidate[],
    targetWeek: "current" | "next",
  ) => Promise<readonly string[]>;
  readonly markKeptNext: (item: StatusOverviewItem) => void;
  readonly pasteLines: (
    target: StatusOverviewCreateTarget,
    lines: readonly string[],
    rawCount: number,
  ) => void;
}

function itemCountText(count: number): string {
  return `${String(count)} ${count === 1 ? "item" : "items"}`;
}

function executeBatchCarry({
  editor,
  selected,
  targetWeek,
  commitBatch,
  onKeepNextIds,
  onRecordCarried,
}: {
  readonly editor: ReadyEditor;
  readonly selected: readonly CarryCandidate[];
  readonly targetWeek: "current" | "next";
  readonly commitBatch: (change: OverviewCommitChange) => Promise<boolean>;
  readonly onKeepNextIds: (ids: readonly string[], keep: boolean) => void;
  readonly onRecordCarried: (ids: readonly string[]) => void;
}): Promise<readonly string[]> {
  const { nextItems, addedCount, blockedCount, carriedStableIds } = buildBatchCarryWeekItems(
    editor,
    selected,
    targetWeek,
  );
  if (addedCount === 0) {
    const blocked = selected.find((entry) => entry.carryDisabledReason)?.carryDisabledReason;
    const message =
      blocked ??
      (blockedCount > 0
        ? "Selected items cannot be carried into your stages this week."
        : "Selected items are already in this week's report.");
    toast.info(message);
    return Promise.resolve([]);
  }
  const weekLabel = targetWeek === "current" ? "This week" : "Next week";
  return commitBatch({
    section: editor.draft.section,
    target: { kind: "batch", stableId: `carry:${targetWeek}`, week: targetWeek },
    patch: { kind: WEEK_ITEMS_PATCH_KIND, week: targetWeek, items: nextItems },
    message: `Carried ${itemCountText(addedCount)} to ${weekLabel}.`,
  }).then((saved) => {
    if (saved) {
      onRecordCarried(carriedStableIds);
      if (targetWeek === "next") onKeepNextIds(carriedStableIds, true);
      return carriedStableIds;
    }
    return [];
  });
}

function pasteSummaryMessage(rawCount: number, addedCount: number): string {
  const skipped = Math.max(0, rawCount - addedCount);
  const skippedNote = skipped > 0 ? ` Skipped ${String(skipped)} empty.` : "";
  return `Pasted ${String(rawCount)} lines -> added ${itemCountText(addedCount)}.${skippedNote}`;
}

function executePasteLines({
  editor,
  target,
  lines,
  rawCount,
  writeWithUndo,
  onStatus,
}: {
  readonly editor: ReadyEditor;
  readonly target: StatusOverviewCreateTarget;
  readonly lines: readonly string[];
  readonly rawCount: number;
  readonly writeWithUndo: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly onStatus: (key: string, message: string | null) => void;
}): void {
  const built = buildPastedWeekItems(editor, target, lines);
  const key = `${target.unitKind}:${target.unitId}:${target.source}`;
  if (built.error) {
    toast.error(built.error);
    onStatus(key, built.error);
    return;
  }
  const addedSet = new Set(built.addedStableIds);
  void writeWithUndo({
    section: editor.draft.section,
    target: {
      kind: "batch",
      stableId: `paste:${key}`,
      stableIds: built.addedStableIds,
      week: target.source,
    },
    patch: { kind: WEEK_ITEMS_PATCH_KIND, week: target.source, items: built.nextItems },
    message: `Added ${itemCountText(built.addedCount)} from paste.`,
    reverse: (ready) => {
      const latestItems =
        target.source === "current"
          ? ready.view.viewModel.ownCurrentWeekItems
          : ready.view.viewModel.ownNextWeekItems;
      const locked = ready.view.viewModel.publishedLockedItemIds;
      const matched = latestItems.filter(
        (entry) => entry.stableId !== undefined && addedSet.has(entry.stableId),
      );
      if (matched.length === 0 || matched.some((entry) => entry.id && locked.has(entry.id))) {
        return null;
      }
      onStatus(key, null);
      return {
        kind: WEEK_ITEMS_PATCH_KIND,
        week: target.source,
        items: latestItems.filter(
          (entry) => !(entry.stableId !== undefined && addedSet.has(entry.stableId)),
        ),
      };
    },
  }).then((saved) => {
    onStatus(
      key,
      saved
        ? pasteSummaryMessage(rawCount, built.addedCount)
        : "Could not save pasted items. Try pasting again.",
    );
  });
}

function applyKeptIds(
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

function applyPasteStatus(
  prev: Readonly<Record<string, string>>,
  key: string,
  message: string | null,
): Readonly<Record<string, string>> {
  if (message === null) {
    const { [key]: _removed, ...rest } = prev;
    return rest;
  }
  return { ...prev, [key]: message };
}

interface ReportFlowState {
  readonly reportId: string;
  readonly chosenStep: GuidedWeeklyStep | null;
  readonly keptNextIds: ReadonlySet<string>;
  readonly sessionCarriedIds: ReadonlySet<string>;
  readonly pasteStatusByKey: Readonly<Record<string, string>>;
}

function emptyFlowState(reportId: string): ReportFlowState {
  return {
    reportId,
    chosenStep: null,
    keptNextIds: new Set(),
    sessionCarriedIds: new Set(),
    pasteStatusByKey: {},
  };
}

function useReportFlowState(reportId: string) {
  const [scoped, setScoped] = useState<ReportFlowState>(() => emptyFlowState(reportId));
  if (scoped.reportId !== reportId) setScoped(emptyFlowState(reportId));
  const active = scoped.reportId === reportId ? scoped : emptyFlowState(reportId);
  const update = (
    targetId: string,
    patch: (current: ReportFlowState) => Partial<ReportFlowState>,
  ) => setScoped((prev) => (prev.reportId === targetId ? { ...prev, ...patch(prev) } : prev));
  return { active, update };
}

interface UseGuidedWeeklyFlowArgs {
  readonly reportId: string;
  readonly editor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly openWorkItems: readonly OpenWorkRegisterItem[];
  readonly priorOpenStableIds?: ReadonlySet<string> | undefined;
  readonly pendingInput: boolean;
  readonly writeWithUndo: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly commitBatch: (change: OverviewCommitChange) => Promise<boolean>;
}

export function useGuidedWeeklyFlow(args: UseGuidedWeeklyFlowArgs): GuidedWeeklyFlowHandle {
  const { reportId, editor, model, openWorkItems, priorOpenStableIds, pendingInput } = args;
  const { active, update } = useReportFlowState(reportId);
  const [carryBusy, setCarryBusy] = useState(false);

  const { all: candidates, predecessorCount } = collectCarryCandidates(
    model,
    openWorkItems,
    active.keptNextIds,
  );
  const carriedItems = collectCarriedItems(model, active.sessionCarriedIds, priorOpenStableIds);
  const step: GuidedWeeklyStep = active.chosenStep ?? (predecessorCount > 0 ? "carry" : "write");

  const markKeptNext = (item: StatusOverviewItem) => {
    const id = item.stableId ?? item.recordId ?? item.key;
    update(reportId, (cur) => ({
      chosenStep: cur.chosenStep ?? "carry",
      keptNextIds: applyKeptIds(cur.keptNextIds, [id], true),
    }));
  };

  const batchCarry = async (
    selected: readonly CarryCandidate[],
    targetWeek: "current" | "next",
  ): Promise<readonly string[]> => {
    if (!editor || pendingInput || carryBusy || selected.length === 0) return [];
    update(reportId, (cur) => ({ chosenStep: cur.chosenStep ?? "carry" }));
    setCarryBusy(true);
    try {
      return await executeBatchCarry({
        editor,
        selected,
        targetWeek,
        commitBatch: args.commitBatch,
        onKeepNextIds: (ids, keep) =>
          update(reportId, (cur) => ({ keptNextIds: applyKeptIds(cur.keptNextIds, ids, keep) })),
        onRecordCarried: (ids) =>
          update(reportId, (cur) => ({
            sessionCarriedIds: applyKeptIds(cur.sessionCarriedIds, ids, true),
          })),
      });
    } finally {
      setCarryBusy(false);
    }
  };

  const pasteLines = (
    target: StatusOverviewCreateTarget,
    lines: readonly string[],
    rawCount: number,
  ): void => {
    if (!editor || pendingInput) return;
    executePasteLines({
      editor,
      target,
      lines,
      rawCount,
      writeWithUndo: args.writeWithUndo,
      onStatus: (key, message) =>
        update(reportId, (cur) => ({
          pasteStatusByKey: applyPasteStatus(cur.pasteStatusByKey, key, message),
        })),
    });
  };

  return {
    reportId,
    step,
    setStep: (nextStep) => update(reportId, () => ({ chosenStep: nextStep })),
    candidates,
    carriedItems,
    carryBusy,
    keptNextStableIds: active.keptNextIds,
    pasteStatusByKey: active.pasteStatusByKey,
    batchCarry,
    markKeptNext,
    pasteLines,
  };
}
