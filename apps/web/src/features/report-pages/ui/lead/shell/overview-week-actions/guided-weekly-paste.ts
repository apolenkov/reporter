import { toast } from "sonner";

import type { AppTranslator } from "../../../../../../i18n/provider";
import {
  duplicateLineIndexes,
  type PasteStatus,
  type StatusOverviewCreateTarget,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import { buildPastedWeekItems } from "../guided-weekly-state/guided-weekly-carry-support";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { OverviewUndoWrite } from "../use-overview-record-editor/use-overview-undo";
const WEEK_ITEMS_PATCH_KIND = "week-items" as const;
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

export type BatchStatus =
  | string
  | (Exclude<PasteStatus, string> & {
      readonly valid: (editor: ReadyEditor | null) => boolean;
    });

interface PasteRequest {
  readonly prepared?: ((ids: readonly string[]) => void) | undefined;
  readonly model: StatusOverviewModel;
  readonly editor: ReadyEditor | null;
  readonly target: StatusOverviewCreateTarget;
  readonly lines: readonly string[];
  readonly rawCount: number;
  readonly pendingInput: boolean;
  readonly writeWithUndo: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly onStatus: (key: string, message: BatchStatus | null) => void;
  readonly t: AppTranslator<"leadPeriod">;
  readonly locale: "en" | "ru";
}

interface PasteWrite extends PasteRequest {
  readonly editor: ReadyEditor;
  readonly key: string;
  readonly built: ReturnType<typeof buildPastedWeekItems>;
}

function pasteChange(input: PasteWrite): OverviewUndoWrite {
  const { editor, target, key, built, onStatus, t } = input;
  return {
    section: editor.draft.section,
    target: {
      kind: "batch",
      stableId: `paste:${key}`,
      stableIds: built.addedStableIds,
      week: target.source,
    },
    patch: { kind: WEEK_ITEMS_PATCH_KIND, week: target.source, items: built.nextItems },
    onConfirmed: pasteConfirmation(input),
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

export async function runPasteLines(request: PasteRequest): Promise<boolean> {
  const { editor, target, lines, onStatus, t, locale } = request;
  if (!editor || request.pendingInput) return false;
  const built = buildPastedWeekItems(editor, target, { lines, locale });
  const key = `${target.unitKind}:${target.unitId}:${target.source}`;
  if (built.error) {
    toast.error(built.error);
    onStatus(key, built.error);
    return false;
  }
  request.prepared?.(built.addedStableIds);
  const saved = await request.writeWithUndo(pasteChange({ ...request, editor, key, built }));
  if (!saved) onStatus(key, t("guided.pasteSaveFailed"));
  return saved;
}

export function applyPasteStatus(
  prev: Readonly<Record<string, BatchStatus>>,
  key: string,
  message: BatchStatus | null,
): Readonly<Record<string, BatchStatus>> {
  if (message === null) {
    return Object.fromEntries(Object.entries(prev).filter(([name]) => name !== key));
  }
  return { ...prev, [key]: message };
}

function repeatedIds({ target, model, lines, built }: PasteWrite) {
  const unit = model.units.find((row) => row.kind === target.unitKind && row.id === target.unitId);
  const column = target.source === "current" ? unit?.columns.currentWeek : unit?.columns.nextWeek;
  const repeated = duplicateLineIndexes(lines, column?.items.map((item) => item.text) ?? []);
  return new Set(repeated.flatMap((i) => built.addedStableIds[i] ?? []));
}

function removalChange(
  ready: ReadyEditor,
  input: PasteWrite,
  ids: ReadonlySet<string>,
): OverviewUndoWrite | null {
  const { target, key, t } = input;
  const week = target.source;
  const view = ready.view.viewModel;
  const items = week === "current" ? view.ownCurrentWeekItems : view.ownNextWeekItems;
  const matches = items.filter((item) => item.stableId && ids.has(item.stableId));
  if (
    matches.length !== ids.size ||
    matches.some((item) => item.id && view.publishedLockedItemIds.has(item.id))
  )
    return null;
  return {
    section: ready.draft.section,
    target: { kind: "batch", stableId: `duplicates:${key}`, stableIds: [...ids], week },
    patch: {
      kind: WEEK_ITEMS_PATCH_KIND,
      week,
      items: items.filter((item) => !item.stableId || !ids.has(item.stableId)),
    },
    message: t("guided.removedDuplicates", { count: ids.size }),
    reverse: () => ({ kind: WEEK_ITEMS_PATCH_KIND, week, items }),
  };
}

function pasteConfirmation(input: PasteWrite): NonNullable<OverviewUndoWrite["onConfirmed"]> {
  const { key, onStatus, t, rawCount, built } = input;
  const ids = repeatedIds(input);
  return ({ undo, current, valid }) => {
    if (ids.size === 0) {
      onStatus(key, pasteSummaryMessage(rawCount, built.addedCount, t));
      return undefined;
    }
    onStatus(key, {
      message: t("guided.pasteDuplicates", { count: built.addedCount, duplicates: ids.size }),
      valid,
      // pasteReversal clears the notice only after the undo guards pass.
      undo,
      remove: () => {
        const ready = current();
        if (!ready) return;
        const change = removalChange(ready, input, ids);
        if (change)
          void input.writeWithUndo(change).then((saved) => {
            if (saved) onStatus(key, null);
          });
      },
    });
    return "inline";
  };
}
