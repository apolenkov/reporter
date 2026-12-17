import type { ItemWorkflowStatus, LeadStatusOverviewOutput } from "@weeklyreport/shared";
import type { SetStateAction } from "react";

import { useAppLocale } from "../../../../../../i18n/provider";
import {
  defaultCreateStatus,
  type ItemStatusInput,
  type KanbanItem,
  type StatusOverviewCreateTarget,
  type StatusOverviewEditTarget,
  type StatusOverviewItem,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import { buildConfirmCarriedItemPatch } from "../../../../../report-sections";
import {
  buildStatusOverviewItemPatch,
  createOverviewComposerState,
  findEditableItem,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { buildPriorPlanSeed } from "../overview-active-record/overview-editor-recovery";
import { moveWithoutEditor, type WhenIdle } from "../overview-active-record/overview-in-place-move";
import { overviewMoveEditorItem } from "../overview-input-provider/overview-item-save";
import { useEditorSettle } from "../retained-record-copy-form/use-editor-settle";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import {
  useSetItemStages,
  useSetItemStatus,
} from "../use-overview-record-editor/use-overview-status-openers";

interface UseOverviewEditOpenersResult {
  editItem: (target: StatusOverviewEditTarget) => void;
  editRecord: (target: StatusOverviewEditTarget) => void;
  editItemText: (item: StatusOverviewItem, text: string) => void;
  moveItem: (item: StatusOverviewItem, target: "current" | "next", focusKey?: string) => void;
  confirmItem: (item: StatusOverviewItem) => void;
  setItemStatus: (
    item: StatusOverviewItem,
    status: Parameters<
      (
        item: StatusOverviewItem,
        status: ItemWorkflowStatus,
        input?: ItemStatusInput,
      ) => Promise<string | null>
    >[1],
    _focusKey?: string,
    input?: Parameters<
      (
        item: StatusOverviewItem,
        status: ItemWorkflowStatus,
        input?: ItemStatusInput,
      ) => Promise<string | null>
    >[2],
  ) => Promise<string | null>;
  setItemStages: (
    item: StatusOverviewItem,
    stageNames: readonly string[],
  ) => Promise<string | null>;
}

interface UseOverviewCreateOpenersResult {
  addItem: (target: StatusOverviewCreateTarget, text: string) => void;
  planItem: (item: StatusOverviewItem) => void;
  changeWeek: (week: "current" | "next") => void;
}

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

interface OpenersArgs {
  readonly editor: ReadyEditor | null;
  readonly model: StatusOverviewModel;
  readonly output?: LeadStatusOverviewOutput | undefined;
  readonly dialog: OverviewItemDialogState | null;
  readonly isReadOnly: boolean;
  readonly setDialog: (action: SetStateAction<OverviewItemDialogState | null>) => void;
  readonly rememberFocus: (explicitOriginKey?: string) => void;
  readonly focusMoved: (identity: string | null) => void;
  readonly resetAttempt: () => void;
}

function editDialogState(
  editor: ReadyEditor,
  {
    target,
    week,
    item,
    dialogItem,
    promotionTarget,
  }: {
    readonly target: StatusOverviewEditTarget;
    readonly week: "current" | "next";
    readonly item: KanbanItem;
    readonly dialogItem: KanbanItem;
    readonly promotionTarget: "current" | undefined;
  },
): OverviewItemDialogState {
  const sourceRecord = editor.draft.section.items.find((row) => row.id === item.id);
  const sourceItem = sourceRecord
    ? { ...item, nextStepText: sourceRecord.nextStepText ?? null }
    : item;
  return {
    ...createOverviewComposerState(editor, target, dialogItem),
    week,
    mode: "edit",
    stableId: sourceRecord?.stableId ?? null,
    target,
    item: dialogItem,
    ...(promotionTarget
      ? {
          promotion: {
            target: promotionTarget,
            commandId: crypto.randomUUID(),
            sourceItem,
            pending: false,
          },
        }
      : {}),
  };
}

// The inline text editor commits only the description: the week-items patch
// rebuilds the item with its stored progress, placement and stableId, and —
// like a canonical dialog save of the same item — clears the carry marker of
// a still-unconfirmed Current item. A no-op or blank commit writes nothing.
function applyItemTextEdit(
  whenIdle: WhenIdle,
  target: StatusOverviewEditTarget,
  text: string,
): void {
  if (target.focusNextStep === true) return;
  whenIdle((ready) => {
    const draftItem = findEditableItem(ready, target);
    if (!draftItem) return;
    const { viewModel } = ready.view;
    const patch = buildStatusOverviewItemPatch(
      target,
      viewModel.ownCurrentWeekItems,
      viewModel.ownNextWeekItems,
      { ...draftItem, text },
    );
    if (draftItem.text !== text && patch) ready.draft.apply(patch);
    const confirm = buildConfirmCarriedItemPatch(ready.draft.section, draftItem.id);
    if (confirm) ready.draft.apply(confirm);
  });
}

// A running outcome command locks the draft: apply right after it.
function applyCarriedConfirmation(whenIdle: WhenIdle, item: StatusOverviewItem): void {
  const recordId = item.recordId;
  if (!recordId) return;
  whenIdle((ready) => {
    const patch = buildConfirmCarriedItemPatch(ready.draft.section, recordId);
    if (patch) ready.draft.apply(patch);
  });
}

// The canonical editor path for a move: the move may swap the visible item
// (a promoted next step) and always carries the focus-return key.
function moveEditorOptions(
  editor: ReadyEditor,
  item: Parameters<typeof overviewMoveEditorItem>[1],
  target: "current" | "next",
  focusKey: string | undefined,
) {
  const move = overviewMoveEditorItem(editor, item, target);
  return {
    visibleItem: move.item,
    promotionTarget: move.promotion,
    focusKey,
  };
}

export function useOverviewEditOpeners({
  editor,
  dialog,
  isReadOnly,
  setDialog,
  rememberFocus,
  focusMoved,
  resetAttempt,
}: OpenersArgs): UseOverviewEditOpenersResult {
  const locale = useAppLocale();
  const { whenIdle } = useEditorSettle(editor);
  const setItemStatus = useSetItemStatus(editor, isReadOnly, dialog);
  const setItemStages = useSetItemStages(editor, isReadOnly, dialog);
  const openEditItem = (
    target: StatusOverviewEditTarget,
    week: "current" | "next",
    options: {
      record?: boolean;
      visibleItem?: KanbanItem | undefined;
      promotionTarget?: "current" | undefined;
      focusKey?: string | undefined;
    } = {},
  ): void => {
    const { visibleItem, promotionTarget, focusKey } = options;
    if (!editor || isReadOnly || dialog) return;
    const item = findEditableItem(editor, target);
    if (!item) return;
    rememberFocus(focusKey);
    resetAttempt();
    setDialog({
      ...editDialogState(editor, {
        target,
        week,
        item,
        dialogItem: visibleItem ?? item,
        promotionTarget,
      }),
      ...(options.record ? { surface: "record" as const } : {}),
    });
  };
  const moveItem = (
    item: StatusOverviewItem,
    target: "current" | "next",
    focusKey?: string,
  ): void => {
    const { editTarget } = item;
    if (!editor || isReadOnly || dialog || !editTarget) return;
    const section = editor.draft.section;
    if (moveWithoutEditor({ whenIdle, focusMoved, section, item, target, locale })) return;
    const move = { text: item.text, editTarget };
    openEditItem(editTarget, target, moveEditorOptions(editor, move, target, focusKey));
  };
  const confirmItem = (item: StatusOverviewItem): void => {
    if (!editor || isReadOnly || dialog) return;
    applyCarriedConfirmation(whenIdle, item);
  };
  const editItemText = (item: StatusOverviewItem, text: string): void => {
    const target = item.editTarget;
    if (!editor || isReadOnly || dialog || !target) return;
    applyItemTextEdit(whenIdle, target, text);
  };
  return {
    editItem: (target: StatusOverviewEditTarget) => openEditItem(target, target.source),
    editRecord: (target: StatusOverviewEditTarget) =>
      openEditItem(target, target.source, { record: true }),
    editItemText,
    moveItem,
    confirmItem,
    setItemStatus,
    setItemStages,
  };
}

export function useOverviewCreateOpeners({
  editor,
  model,
  output,
  dialog,
  isReadOnly,
  setDialog,
  rememberFocus,
  resetAttempt,
}: OpenersArgs): UseOverviewCreateOpenersResult {
  const locale = useAppLocale();
  const addItem = (target: StatusOverviewCreateTarget, text: string): void => {
    if (!editor || isReadOnly || dialog) return;
    const unit = model.units.find(
      (candidate) => candidate.kind === target.unitKind && candidate.id === target.unitId,
    );
    if (!unit || unit.historical) return;
    rememberFocus(target.source === "current" ? `add:${unit.key}` : `add:${unit.key}:next`);
    resetAttempt();
    const state = createOverviewComposerState(editor, target, null);
    state.draftStore.setters.setText(text);
    setDialog({
      ...state,
      mode: "create",
      contextual: true,
      target,
    });
  };
  const planItem = (item: StatusOverviewItem): void => {
    if (!editor || isReadOnly || dialog || !item.canResolve || item.source !== "previous") return;
    const planned = buildPriorPlanSeed({
      output,
      currentSection: editor.draft.section,
      model,
      item,
      locale,
    });
    if (!planned) return;
    rememberFocus();
    resetAttempt();
    setDialog({
      ...createOverviewComposerState(editor, planned.target, planned.seed),
      mode: "create",
      target: planned.target,
    });
  };
  // A new item follows the chosen week's starting progress (Next starts
  // Planned) until the lead picks a progress of their own.
  const changeWeek = (week: "current" | "next"): void => {
    if (dialog?.mode === "create" && dialog.submission === null) {
      const { draftStore } = dialog;
      if (
        !draftStore.isStatusChosen() &&
        draftStore.getSnapshot().status === defaultCreateStatus(dialog.week)
      )
        draftStore.setters.setStartingStatus(defaultCreateStatus(week));
    }
    setDialog((current) => (current?.submission === null ? { ...current, week } : current));
  };
  return { addItem, planItem, changeWeek };
}
