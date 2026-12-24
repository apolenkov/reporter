import { toast } from "sonner";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  buildMoveItemPatch,
  buildNextWeekPlanAcknowledgementPatch,
  isSavedNextWeekPlan,
  type StatusOverviewItem,
} from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { OverviewUndoWrite } from "../use-overview-record-editor/use-overview-undo";
import { unitRecordDeletion } from "./overview-save-restore";

const ITEM_PATCH = "item-patch";
type ItemRow = ReadyEditor["draft"]["section"]["items"][number];

interface ItemWriteSource {
  readonly editor: ReadyEditor;
  readonly row: ItemRow;
  readonly itemId: string;
  readonly target: OverviewUndoWrite["target"];
  readonly locale: AppLocale;
}

function acknowledgementChange({
  editor,
  row,
  itemId,
  target,
  locale,
}: ItemWriteSource): OverviewUndoWrite | null {
  const patch = buildNextWeekPlanAcknowledgementPatch(editor.draft.section, itemId);
  if (!patch) return null;
  return {
    section: editor.draft.section,
    target,
    patch,
    message: createTranslatorFor(locale, "leadHeader")("toasts.alreadyPlanned"),
    reverse: (ready) => {
      const current = ready.draft.section.items.find(
        (value) => value.stableId === row.stableId && value.type === "current",
      );
      return current?.id
        ? {
            kind: ITEM_PATCH,
            itemId: current.id,
            patch: { carriedOver: row.carriedOver },
          }
        : null;
    },
  };
}

function moveReversal(row: ItemRow, to: ItemRow["type"]): OverviewUndoWrite["reverse"] {
  const week = row.type;
  return (ready) => {
    const moved = ready.draft.section.items.find(
      (value) => value.stableId === row.stableId && value.type === to,
    );
    if (!moved?.id || !buildMoveItemPatch(ready.draft.section, moved.id, week)) return null;
    return {
      kind: ITEM_PATCH,
      itemId: moved.id,
      patch: { type: week, carriedOver: row.carriedOver },
    };
  };
}

const MOVED_MESSAGE_KEYS = {
  next: "overview.movedToNext",
  current: "overview.movedToThis",
} as const;

function moveChange(source: ItemWriteSource): OverviewUndoWrite | null {
  const { editor, row, itemId, target, locale } = source;
  const { section } = editor.draft;
  const week = row.type;
  const to = week === "current" ? "next" : "current";
  const acknowledgement = to === "next" ? acknowledgementChange(source) : null;
  if (acknowledgement) return acknowledgement;
  const patch = buildMoveItemPatch(section, itemId, to);
  if (!patch) return null;
  return {
    section,
    target,
    patch,
    message: createTranslatorFor(locale, "leadErrors")(MOVED_MESSAGE_KEYS[to]),
    destination: to,
    restoreWeek: week,
    reverse: moveReversal(row, to),
  };
}

// A record that already plans next week and is not waiting for confirmation has
// nothing to write: say so instead of sending a save that changes nothing.
export function announceAlreadyPlanned(
  editor: ReadyEditor,
  item: StatusOverviewItem,
  locale: AppLocale = "en",
): boolean {
  const { section } = editor.draft;
  const row = section.items.find((value) => value.id && value.id === item.recordId);
  if (!row?.id || row.carriedOver || !isSavedNextWeekPlan(section, row.id)) return false;
  toast.info(createTranslatorFor(locale, "leadHeader")("toasts.alreadyPlanned"));
  return true;
}

function latestItemRow(ready: ReadyEditor, row: ItemRow): ItemRow | undefined {
  return ready.draft.section.items.find(
    (other) => other.stableId === row.stableId && other.type === row.type,
  );
}

function nextStepDeletion({
  editor,
  row,
  itemId,
  target,
  locale,
}: ItemWriteSource): OverviewUndoWrite | null {
  if (!row.nextStepText) return null;
  return {
    section: editor.draft.section,
    target,
    patch: {
      kind: ITEM_PATCH,
      itemId,
      patch: { nextStepText: null },
    },
    deletion: true,
    message: createTranslatorFor(locale, "leadErrors")("overview.nextStepDeleted"),
    reverse: (ready) => {
      const parent = latestItemRow(ready, row);
      return parent?.id && !parent.nextStepText
        ? {
            kind: ITEM_PATCH,
            itemId: parent.id,
            patch: { nextStepText: row.nextStepText },
          }
        : null;
    },
  };
}

function ownWeekItems(ready: ReadyEditor, week: ItemRow["type"]) {
  return week === "current"
    ? ready.view.viewModel.ownCurrentWeekItems
    : ready.view.viewModel.ownNextWeekItems;
}

function entryDeletion({
  editor,
  row,
  itemId,
  target,
  locale,
}: ItemWriteSource): OverviewUndoWrite | null {
  if (editor.view.viewModel.publishedLockedItemIds.has(itemId)) return null;
  const week = row.type;
  const deleted = ownWeekItems(editor, week).find((value) => value.id === itemId);
  if (!deleted) return null;
  return {
    section: editor.draft.section,
    target,
    patch: {
      kind: "week-items",
      week,
      items: ownWeekItems(editor, week).filter((value) => value.id !== itemId),
    },
    restoreWeek: week,
    deletion: true,
    message: createTranslatorFor(locale, "leadErrors")("overview.entryDeleted"),
    reverse: (ready) =>
      latestItemRow(ready, row)
        ? null
        : { kind: "week-items", week, items: [...ownWeekItems(ready, week), deleted] },
  };
}

// The saved row behind an overview item that can still be changed.
function editableRow(editor: ReadyEditor, item: StatusOverviewItem) {
  const row = editor.draft.section.items.find((value) => value.id && value.id === item.recordId);
  if (
    !item.stableId ||
    !row?.id ||
    row.stableId !== item.stableId ||
    !item.editTarget ||
    row.resolution
  )
    return null;
  return { row, itemId: row.id, stableId: item.stableId };
}

interface ItemChangeOptions {
  readonly action: "delete" | "step" | "move";
  readonly locale?: AppLocale | undefined;
}

export function itemChange(
  editor: ReadyEditor,
  item: StatusOverviewItem,
  { action, locale = "en" }: ItemChangeOptions,
): OverviewUndoWrite | null {
  const found = editableRow(editor, item);
  if (!found) return null;
  const { row, itemId, stableId } = found;
  const source = { editor, row, itemId, target: { kind: "item" as const, stableId }, locale };
  if (action === "move") return item.editTarget?.focusNextStep ? null : moveChange(source);
  return action === "step" ? nextStepDeletion(source) : entryDeletion(source);
}

// Captures the row's values now: the reversal restores what the edit replaced.
function textReversal(
  stableId: string,
  { text, carriedOver, type }: ItemRow,
): OverviewUndoWrite["reverse"] {
  return (ready) => {
    const updated = ready.draft.section.items.find(
      (entry) => entry.stableId === stableId && entry.type === type,
    );
    if (!updated?.id) return null;
    return {
      kind: ITEM_PATCH,
      itemId: updated.id,
      patch: { text, carriedOver },
    };
  };
}

function inlineTextEditChange(
  readyEditor: ReadyEditor,
  { item, text }: { readonly item: StatusOverviewItem; readonly text: string },
  locale: AppLocale,
): OverviewUndoWrite | null {
  const target = item.editTarget;
  const stableId = item.stableId;
  if (!target || target.focusNextStep || !stableId) return null;
  const row = readyEditor.draft.section.items.find((entry) => entry.id === target.recordId);
  if (!row?.id || row.text === text) return null;
  return {
    section: readyEditor.draft.section,
    target: { kind: "item", stableId },
    patch: {
      kind: ITEM_PATCH,
      itemId: row.id,
      patch: { text, ...(row.carriedOver ? { carriedOver: false } : {}) },
    },
    message: createTranslatorFor(locale, "leadErrors")("overview.itemTextUpdated"),
    reverse: textReversal(stableId, row),
  };
}

interface ReversibleActionsInput {
  readonly readyEditor: ReadyEditor | null;
  readonly pendingInput: boolean;
  readonly write: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly fallbackEditItemText: (item: StatusOverviewItem, text: string) => void;
  readonly locale?: AppLocale | undefined;
}

interface ReversibleOverviewActions {
  readonly move: (item: StatusOverviewItem) => void;
  readonly editItemText: (item: StatusOverviewItem, text: string) => void;
  readonly deleteUnitRecord: (kind: "risk" | "decision", stableId: string) => void;
}

export function buildReversibleOverviewActions({
  readyEditor,
  pendingInput,
  write,
  fallbackEditItemText,
  locale = "en",
}: ReversibleActionsInput): ReversibleOverviewActions {
  return {
    move: (item) => {
      if (!readyEditor || pendingInput) return;
      const change = itemChange(readyEditor, item, { action: "move", locale });
      if (!change || announceAlreadyPlanned(readyEditor, item, locale)) return;
      void write(change);
    },
    editItemText: (item, text) => {
      if (!readyEditor || pendingInput) return;
      const change = inlineTextEditChange(readyEditor, { item, text }, locale);
      if (change) void write(change);
      else fallbackEditItemText(item, text);
    },
    deleteUnitRecord: (kind, stableId) => {
      if (!readyEditor || pendingInput) return;
      const change = unitRecordDeletion(readyEditor, { kind, stableId }, locale);
      if (change) void write(change);
    },
  };
}
