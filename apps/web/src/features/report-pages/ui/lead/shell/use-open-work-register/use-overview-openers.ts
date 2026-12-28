import type { ItemWorkflowStatus, LeadStatusOverviewOutput } from "@weeklyreport/shared";
import type { SetStateAction } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { useAppLocale } from "../../../../../../i18n/provider";
import {
  defaultCreateStatus,
  type KanbanItem,
  type SetStatusOptions,
  type StatusOverviewCreateTarget,
  type StatusOverviewEditTarget,
  type StatusOverviewItem,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import {
  createOverviewComposerState,
  findEditableItem,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { buildPriorPlanSeed } from "../overview-active-record/overview-editor-recovery";
import {
  applyCarriedConfirmation,
  applyItemTextEdit,
  moveWithoutEditor,
  type WhenIdle,
} from "../overview-active-record/overview-in-place-move";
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
    status: ItemWorkflowStatus,
    options?: SetStatusOptions,
  ) => Promise<string | null>;
  setItemStages: (
    item: StatusOverviewItem,
    stageNames: readonly string[],
  ) => Promise<string | null>;
}

interface UseOverviewCreateOpenersResult {
  addItem: (target: StatusOverviewCreateTarget, text: string) => boolean;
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

interface EditDialogInput {
  readonly target: StatusOverviewEditTarget;
  readonly week: "current" | "next";
  readonly item: KanbanItem;
  readonly dialogItem: KanbanItem;
  readonly promotionTarget: "current" | undefined;
}

function editDialogState(editor: ReadyEditor, input: EditDialogInput): OverviewItemDialogState {
  const { target, week, item, dialogItem, promotionTarget } = input;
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

// The canonical editor path for a move: the move may swap the visible item
// (a promoted next step) and always carries the focus-return key.
function moveEditorOptions(
  editor: ReadyEditor,
  item: Parameters<typeof overviewMoveEditorItem>[1],
  { target, focusKey }: { target: "current" | "next"; focusKey: string | undefined },
) {
  const move = overviewMoveEditorItem(editor, item, target);
  return {
    visibleItem: move.item,
    promotionTarget: move.promotion,
    focusKey,
  };
}

interface OpenEditOptions {
  record?: boolean;
  visibleItem?: KanbanItem | undefined;
  promotionTarget?: "current" | undefined;
  focusKey?: string | undefined;
}

// A record's window opens with every field; a next step alone has only its text.
function recordWindow(
  state: OverviewItemDialogState,
  target: StatusOverviewEditTarget,
): OverviewItemDialogState {
  return {
    ...state,
    surface: "record",
    detailsOpen: !target.focusNextStep,
    openedWith: { week: state.week, fields: state.draftStore.getSnapshot() },
  };
}

function editItemOpener({
  editor,
  dialog,
  isReadOnly,
  setDialog,
  rememberFocus,
  resetAttempt,
}: OpenersArgs) {
  return (
    target: StatusOverviewEditTarget,
    week: "current" | "next",
    options: OpenEditOptions = {},
  ): void => {
    const { visibleItem, promotionTarget, record } = options;
    if (!editor || isReadOnly || dialog) return;
    const item = findEditableItem(editor, target);
    if (!item) return;
    rememberFocus(options.focusKey);
    resetAttempt();
    const dialogItem = visibleItem ?? item;
    const state = editDialogState(editor, { target, week, item, dialogItem, promotionTarget });
    setDialog(record ? recordWindow(state, target) : state);
  };
}

interface DraftOpenerContext {
  readonly args: OpenersArgs;
  readonly whenIdle: WhenIdle;
  readonly locale: AppLocale;
}

function itemMover(
  { args, whenIdle, locale }: DraftOpenerContext,
  openEditItem: ReturnType<typeof editItemOpener>,
) {
  const { editor, dialog, isReadOnly, focusMoved } = args;
  return (item: StatusOverviewItem, target: "current" | "next", focusKey?: string): void => {
    const { editTarget } = item;
    if (!editor || isReadOnly || dialog || !editTarget) return;
    const section = editor.draft.section;
    if (moveWithoutEditor({ whenIdle, focusMoved, section, item, target, locale })) return;
    const move = { text: item.text, editTarget };
    openEditItem(editTarget, target, moveEditorOptions(editor, move, { target, focusKey }));
  };
}

// Openers that may write to the draft without opening a dialog.
function draftOpeners(context: DraftOpenerContext) {
  const { args, whenIdle } = context;
  const { editor, dialog, isReadOnly } = args;
  const openEditItem = editItemOpener(args);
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
    editItem: (target: StatusOverviewEditTarget) => {
      openEditItem(target, target.source, { record: true });
    },
    editRecord: (target: StatusOverviewEditTarget) => {
      openEditItem(target, target.source, { record: true });
    },
    editItemText,
    moveItem: itemMover(context, openEditItem),
    confirmItem,
  };
}

export function useOverviewEditOpeners(args: OpenersArgs): UseOverviewEditOpenersResult {
  const { editor, dialog, isReadOnly } = args;
  const locale = useAppLocale();
  const { whenIdle } = useEditorSettle(editor);
  const setItemStatus = useSetItemStatus(editor, isReadOnly, dialog);
  const setItemStages = useSetItemStages(editor, isReadOnly, dialog);
  return {
    ...draftOpeners({ args, whenIdle, locale }),
    setItemStatus,
    setItemStages,
  };
}

function itemAdder({
  editor,
  model,
  dialog,
  isReadOnly,
  setDialog,
  rememberFocus,
  resetAttempt,
}: OpenersArgs) {
  return (target: StatusOverviewCreateTarget, text: string): boolean => {
    if (!editor || isReadOnly || dialog) return false;
    const unit = model.units.find(
      (candidate) => candidate.kind === target.unitKind && candidate.id === target.unitId,
    );
    if (!unit || unit.historical) return false;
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
    return true;
  };
}

function itemPlanner(args: OpenersArgs, locale: AppLocale) {
  const { editor, model, output, dialog, isReadOnly } = args;
  return (item: StatusOverviewItem): void => {
    if (!editor || isReadOnly || dialog || !item.canResolve || item.source !== "previous") return;
    const planned = buildPriorPlanSeed({
      output,
      currentSection: editor.draft.section,
      model,
      item,
      locale,
    });
    if (!planned) return;
    args.rememberFocus();
    args.resetAttempt();
    args.setDialog({
      ...createOverviewComposerState(editor, planned.target, planned.seed),
      mode: "create",
      target: planned.target,
    });
  };
}

// A new item follows the chosen week's starting progress (Next starts
// Planned) until the lead picks a progress of their own.
function weekChanger({ dialog, setDialog }: OpenersArgs) {
  return (week: "current" | "next"): void => {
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
}

export function useOverviewCreateOpeners(args: OpenersArgs): UseOverviewCreateOpenersResult {
  const locale = useAppLocale();
  return {
    addItem: itemAdder(args),
    planItem: itemPlanner(args, locale),
    changeWeek: weekChanger(args),
  };
}
