import { toast } from "sonner";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  buildMoveItemPatch,
  buildNextWeekPlanAcknowledgementPatch,
  type DraftPatch,
  isSavedNextWeekPlan,
  type StatusOverviewItem,
} from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { OverviewUndoWrite } from "../use-overview-record-editor/use-overview-undo";

const ITEM_PATCH = "item-patch";
function acknowledgementChange(
  editor: ReadyEditor,
  row: ReadyEditor["draft"]["section"]["items"][number],
  target: OverviewUndoWrite["target"],
  locale: AppLocale,
): OverviewUndoWrite | null {
  if (!row.id) return null;
  const patch = buildNextWeekPlanAcknowledgementPatch(editor.draft.section, row.id);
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

function moveChange(
  editor: ReadyEditor,
  row: ReadyEditor["draft"]["section"]["items"][number],
  target: OverviewUndoWrite["target"],
  locale: AppLocale,
): OverviewUndoWrite | null {
  const { section } = editor.draft;
  const week = row.type;
  if (!row.id) return null;
  const to = week === "current" ? "next" : "current";
  if (to === "next") {
    const acknowledgement = acknowledgementChange(editor, row, target, locale);
    if (acknowledgement) return acknowledgement;
  }
  const patch = buildMoveItemPatch(section, row.id, to);
  if (!patch) return null;
  return {
    section,
    target,
    patch,
    message: createTranslatorFor(
      locale,
      "leadErrors",
    )(to === "next" ? "overview.movedToNext" : "overview.movedToThis"),
    destination: to,
    restoreWeek: week,
    reverse: (ready) => {
      const moved = ready.draft.section.items.find(
        (value) => value.stableId === row.stableId && value.type === to,
      );
      if (!moved?.id || !buildMoveItemPatch(ready.draft.section, moved.id, week)) return null;
      return {
        kind: ITEM_PATCH,
        itemId: moved.id,
        patch: { type: week, carriedOver: row.carriedOver },
      };
    },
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

export function itemChange(
  editor: ReadyEditor,
  item: StatusOverviewItem,
  action: "delete" | "step" | "move",
  locale: AppLocale = "en",
): OverviewUndoWrite | null {
  const { section } = editor.draft;
  const row = section.items.find((value) => value.id && value.id === item.recordId);
  if (
    !item.stableId ||
    !row?.id ||
    row.stableId !== item.stableId ||
    !item.editTarget ||
    row.resolution
  )
    return null;
  const target = { kind: "item" as const, stableId: item.stableId };
  const week = row.type;
  const latestRow = (ready: ReadyEditor) =>
    ready.draft.section.items.find(
      (other) => other.stableId === row.stableId && other.type === week,
    );
  if (action === "move")
    return item.editTarget.focusNextStep ? null : moveChange(editor, row, target, locale);
  if (action === "step") {
    if (!row.nextStepText) return null;
    return {
      section,
      target,
      patch: {
        kind: ITEM_PATCH,
        itemId: row.id,
        patch: { nextStepText: null },
      },
      deletion: true,
      message: createTranslatorFor(locale, "leadErrors")("overview.nextStepDeleted"),
      reverse: (ready) => {
        const parent = latestRow(ready);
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
  if (editor.view.viewModel.publishedLockedItemIds.has(row.id)) return null;
  const list = (ready: ReadyEditor) =>
    week === "current"
      ? ready.view.viewModel.ownCurrentWeekItems
      : ready.view.viewModel.ownNextWeekItems;
  const deleted = list(editor).find((value) => value.id === row.id);
  if (!deleted) return null;
  return {
    section,
    target,
    patch: {
      kind: "week-items",
      week,
      items: list(editor).filter((value) => value.id !== row.id),
    },
    restoreWeek: week,
    deletion: true,
    message: createTranslatorFor(locale, "leadErrors")("overview.entryDeleted"),
    reverse: (ready) =>
      latestRow(ready) ? null : { kind: "week-items", week, items: [...list(ready), deleted] },
  };
}
function unitRecordDeletion(
  editor: ReadyEditor,
  kind: "risk" | "decision",
  stableId: string,
  locale: AppLocale,
): OverviewUndoWrite | null {
  const view = editor.view.viewModel;
  const reportSectionId = editor.draft.section.reportSectionId;
  const entry =
    kind === "risk"
      ? view.ownRisks.find((row) => row.stableId === stableId)
      : view.ownDecisions.find((row) => row.stableId === stableId);
  if (!entry || entry.foreign) return null;
  const record =
    "severity" in entry ? { kind: "risk" as const, entry } : { kind: "decision" as const, entry };
  const patch: DraftPatch = {
    kind: "discard-created-record",
    reportSectionId,
    record,
  };
  return {
    section: editor.draft.section,
    target: { kind, stableId },
    patch,
    deletion: true,
    message: createTranslatorFor(
      locale,
      "leadErrors",
    )(kind === "risk" ? "overview.riskDeleted" : "overview.decisionDeleted"),
    reverse: () => ({ kind: "create-record", reportSectionId, record }),
  };
}

function inlineTextEditChange(
  readyEditor: ReadyEditor,
  item: StatusOverviewItem,
  text: string,
  locale: AppLocale,
): OverviewUndoWrite | null {
  const target = item.editTarget;
  const stableId = item.stableId;
  if (!target || target.focusNextStep || !stableId) return null;
  const row = readyEditor.draft.section.items.find((entry) => entry.id === target.recordId);
  if (!row?.id || row.text === text) return null;
  const previousText = row.text;
  const previousCarried = row.carriedOver;
  const rowType = row.type;
  return {
    section: readyEditor.draft.section,
    target: { kind: "item", stableId },
    patch: {
      kind: ITEM_PATCH,
      itemId: row.id,
      patch: { text, ...(previousCarried ? { carriedOver: false } : {}) },
    },
    message: createTranslatorFor(locale, "leadErrors")("overview.itemTextUpdated"),
    reverse: (ready) => {
      const updated = ready.draft.section.items.find(
        (entry) => entry.stableId === stableId && entry.type === rowType,
      );
      if (!updated?.id) return null;
      return {
        kind: ITEM_PATCH,
        itemId: updated.id,
        patch: { text: previousText, carriedOver: previousCarried },
      };
    },
  };
}

export function buildReversibleOverviewActions({
  readyEditor,
  pendingInput,
  write,
  fallbackEditItemText,
  locale = "en",
}: {
  readonly readyEditor: ReadyEditor | null;
  readonly pendingInput: boolean;
  readonly write: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly fallbackEditItemText: (item: StatusOverviewItem, text: string) => void;
  readonly locale?: AppLocale | undefined;
}): {
  readonly move: (item: StatusOverviewItem) => void;
  readonly editItemText: (item: StatusOverviewItem, text: string) => void;
  readonly deleteUnitRecord: (kind: "risk" | "decision", stableId: string) => void;
} {
  return {
    move: (item) => {
      if (!readyEditor || pendingInput) return;
      const change = itemChange(readyEditor, item, "move", locale);
      if (!change || announceAlreadyPlanned(readyEditor, item, locale)) return;
      void write(change);
    },
    editItemText: (item, text) => {
      if (!readyEditor || pendingInput) return;
      const change = inlineTextEditChange(readyEditor, item, text, locale);
      if (change) void write(change);
      else fallbackEditItemText(item, text);
    },
    deleteUnitRecord: (kind, stableId) => {
      if (!readyEditor || pendingInput) return;
      const change = unitRecordDeletion(readyEditor, kind, stableId, locale);
      if (change) void write(change);
    },
  };
}
