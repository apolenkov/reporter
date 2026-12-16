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
  ) => Promise<boolean>;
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
}): Promise<boolean> {
  const { nextItems, addedCount } = buildBatchCarryWeekItems(editor, selected, targetWeek);
  if (addedCount === 0) {
    toast.info("Selected items are already in this week's report.");
    return Promise.resolve(false);
  }
  const selectedIds = selected.map((entry) => entry.stableId);
  const weekLabel = targetWeek === "current" ? "This week" : "Next week";
  return commitBatch({
    section: editor.draft.section,
    target: { kind: "batch", stableId: `carry:${targetWeek}`, week: targetWeek },
    patch: { kind: WEEK_ITEMS_PATCH_KIND, week: targetWeek, items: nextItems },
    message: `Carried ${itemCountText(addedCount)} to ${weekLabel}.`,
  }).then((saved) => {
    if (saved) {
      onRecordCarried(selectedIds);
      if (targetWeek === "next") onKeepNextIds(selectedIds, true);
    }
    return saved;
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
    target: { kind: "batch", stableId: `paste:${key}`, week: target.source },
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

interface UseGuidedWeeklyFlowArgs {
  readonly editor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly openWorkItems: readonly OpenWorkRegisterItem[];
  readonly pendingInput: boolean;
  readonly writeWithUndo: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly commitBatch: (change: OverviewCommitChange) => Promise<boolean>;
}

export function useGuidedWeeklyFlow({
  editor,
  model,
  openWorkItems,
  pendingInput,
  writeWithUndo,
  commitBatch,
}: UseGuidedWeeklyFlowArgs): GuidedWeeklyFlowHandle {
  const [chosenStep, setChosenStep] = useState<GuidedWeeklyStep | null>(null);
  const [keptNextIds, setKeptNextIds] = useState<ReadonlySet<string>>(() => new Set());
  const [sessionCarriedIds, setSessionCarriedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [carryBusy, setCarryBusy] = useState(false);
  const [pasteStatusByKey, setPasteStatusByKey] = useState<Readonly<Record<string, string>>>({});

  const { all: candidates, predecessorCount } = collectCarryCandidates(
    model,
    openWorkItems,
    keptNextIds,
  );
  const carriedItems = collectCarriedItems(model, sessionCarriedIds);
  const step: GuidedWeeklyStep = chosenStep ?? (predecessorCount > 0 ? "carry" : "write");
  const updateKeptNextIds = (ids: readonly string[], keep: boolean) =>
    setKeptNextIds((prev) => applyKeptIds(prev, ids, keep));

  const markKeptNext = (item: StatusOverviewItem) => {
    setChosenStep((current) => current ?? "carry");
    updateKeptNextIds([item.stableId ?? item.recordId ?? item.key], true);
  };

  const batchCarry = async (
    selected: readonly CarryCandidate[],
    targetWeek: "current" | "next",
  ): Promise<boolean> => {
    if (!editor || pendingInput || carryBusy || selected.length === 0) return false;
    setChosenStep((current) => current ?? "carry");
    setCarryBusy(true);
    try {
      return await executeBatchCarry({
        editor,
        selected,
        targetWeek,
        commitBatch,
        onKeepNextIds: updateKeptNextIds,
        onRecordCarried: (ids) => setSessionCarriedIds((prev) => applyKeptIds(prev, ids, true)),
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
      writeWithUndo,
      onStatus: (key, message) =>
        setPasteStatusByKey((prev) => applyPasteStatus(prev, key, message)),
    });
  };

  return {
    step,
    setStep: setChosenStep,
    candidates,
    carriedItems,
    carryBusy,
    keptNextStableIds: keptNextIds,
    pasteStatusByKey,
    batchCarry,
    markKeptNext,
    pasteLines,
  };
}
