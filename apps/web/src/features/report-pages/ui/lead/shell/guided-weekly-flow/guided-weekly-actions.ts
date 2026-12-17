import { toast } from "sonner";

import type { AppTranslator } from "../../../../../../i18n/provider";
import type {
  StatusOverviewCreateTarget,
  StatusOverviewItem,
  StatusOverviewModel,
} from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import {
  type OverviewCommitChange,
  type OverviewUndoWrite,
} from "../use-overview-record-editor/use-overview-undo";
import type { CarriedSummaryItem, CarryCandidate } from "./guided-weekly-model";
import { buildBatchCarryWeekItems, buildPastedWeekItems } from "./guided-weekly-patches";

const WEEK_ITEMS_PATCH_KIND = "week-items" as const;
const EMPTY_IDS: ReadonlySet<string> = new Set();

export function executeBatchCarry({
  editor,
  selected,
  targetWeek,
  commitBatch,
  onKeepNextIds,
  onRecordCarried,
  t,
  commonT,
}: {
  readonly editor: ReadyEditor;
  readonly selected: readonly CarryCandidate[];
  readonly targetWeek: "current" | "next";
  readonly commitBatch: (change: OverviewCommitChange) => Promise<boolean>;
  readonly onKeepNextIds: (ids: readonly string[], keep: boolean) => void;
  readonly onRecordCarried: (ids: readonly string[]) => void;
  readonly t: AppTranslator<"leadPeriod">;
  readonly commonT: AppTranslator<"common">;
}): Promise<readonly string[]> {
  const { nextItems, addedCount, blockedCount, carriedStableIds } = buildBatchCarryWeekItems(
    editor,
    selected,
    targetWeek,
  );
  if (addedCount === 0) {
    const blocked = selected.find((entry) => entry.carryDisabledReason)?.carryDisabledReason;
    const message =
      blocked ?? (blockedCount > 0 ? t("guided.cannotCarry") : t("guided.alreadyInReport"));
    toast.info(message);
    return Promise.resolve([]);
  }
  const weekLabel = targetWeek === "current" ? commonT("weeks.current") : commonT("weeks.next");
  return commitBatch({
    section: editor.draft.section,
    target: { kind: "batch", stableId: `carry:${targetWeek}`, week: targetWeek },
    patch: { kind: WEEK_ITEMS_PATCH_KIND, week: targetWeek, items: nextItems },
    message: t("guided.carriedTo", { count: addedCount, week: weekLabel }),
  }).then((saved) => {
    if (saved) {
      onRecordCarried(carriedStableIds);
      if (targetWeek === "next") onKeepNextIds(carriedStableIds, true);
      return carriedStableIds;
    }
    return [];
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

export function executePasteLines({
  editor,
  target,
  lines,
  rawCount,
  writeWithUndo,
  onStatus,
  t,
  locale,
}: {
  readonly editor: ReadyEditor;
  readonly target: StatusOverviewCreateTarget;
  readonly lines: readonly string[];
  readonly rawCount: number;
  readonly writeWithUndo: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly onStatus: (key: string, message: string | null) => void;
  readonly t: AppTranslator<"leadPeriod">;
  readonly locale: "en" | "ru";
}): void {
  const built = buildPastedWeekItems(editor, target, lines, locale);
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
    message: t("guided.addedFromPaste", { count: built.addedCount }),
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
    const { [key]: _removed, ...rest } = prev;
    return rest;
  }
  return { ...prev, [key]: message };
}

function sourceStableIds(
  model: StatusOverviewModel,
  sessionCarriedIds: ReadonlySet<string>,
  priorOpenStableIds: ReadonlySet<string>,
): ReadonlySet<string> {
  const ids = new Set<string>(sessionCarriedIds);
  for (const id of priorOpenStableIds) ids.add(id);
  for (const unit of model.units) {
    for (const item of [...unit.columns.lastWeek.items, ...unit.columns.priorCommitments.items]) {
      if (item.stableId) ids.add(item.stableId);
    }
  }
  return ids;
}

function laneCarriedItems(
  unitName: string,
  destination: "current" | "next",
  items: readonly StatusOverviewItem[],
  sources: ReadonlySet<string>,
): readonly CarriedSummaryItem[] {
  return items
    .filter(
      (item): item is StatusOverviewItem & { readonly stableId: string } =>
        item.stableId !== null && item.resolution === null && sources.has(item.stableId),
    )
    .map((item) => ({
      stableId: item.stableId,
      text: item.text,
      unitName,
      stageNames: item.stageNames,
      destination,
    }));
}

export function collectCarriedItems(
  model: StatusOverviewModel,
  sessionCarriedIds: ReadonlySet<string>,
  priorOpenStableIds: ReadonlySet<string> = EMPTY_IDS,
): readonly CarriedSummaryItem[] {
  const sources = sourceStableIds(model, sessionCarriedIds, priorOpenStableIds);
  if (sources.size === 0) return [];
  const raw = model.units.flatMap((unit) => [
    ...laneCarriedItems(unit.name, "current", unit.columns.currentWeek.items, sources),
    ...laneCarriedItems(unit.name, "next", unit.columns.nextWeek.items, sources),
  ]);
  const seen = new Set<string>();
  return raw.filter((entry) => {
    const key = `${entry.stableId}:${entry.destination}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
