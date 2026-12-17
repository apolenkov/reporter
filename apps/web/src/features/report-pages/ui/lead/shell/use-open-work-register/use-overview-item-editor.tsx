import type { ItemWorkflowStatus, LeadStatusOverviewOutput } from "@weeklyreport/shared";
import {
  type Dispatch,
  type JSX,
  type RefObject,
  type SetStateAction,
  useRef,
  useState,
} from "react";

import { useAppLocale } from "../../../../../../i18n/provider";
import {
  type ItemStatusInput,
  type KanbanItem,
  type StatusOverviewCreateTarget,
  type StatusOverviewEditTarget,
  type StatusOverviewItem,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import {
  OverviewEditorDialog,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { overviewEditorRecoveryReason } from "../overview-active-record/overview-editor-recovery";
import { useRetainedOverviewState } from "../overview-input-provider/overview-input-provider";
import { saveOverviewItem } from "../overview-input-provider/overview-item-save";
import {
  closeOverviewDialog,
  overviewSaveFailure,
  useOverviewSubmissionDriver,
} from "../overview-input-provider/overview-item-submission";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import { type OverviewCreatedFocus, useOverviewFocusReturn } from "./use-overview-focus-return";
import { useOverviewMovedFocus } from "./use-overview-moved-focus";
import { useOverviewCreateOpeners, useOverviewEditOpeners } from "./use-overview-openers";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

export interface OverviewItemEditorResult {
  readonly dialog: OverviewItemDialogState | null;
  readonly requestCloseRef: RefObject<(() => void) | null>;
  readonly restoreDialog: (saved: OverviewItemDialogState) => void;
  readonly showDetails: (origin: HTMLElement) => void;
  readonly dismissDetails: () => void;
  readonly restoreDetailsFocus: () => void;
  readonly error: string | null;
  readonly recoveryReason: string | null;
  readonly editItem: (target: StatusOverviewEditTarget) => void;
  readonly editRecord: (target: StatusOverviewEditTarget) => void;
  readonly editItemText: (item: StatusOverviewItem, text: string) => void;
  readonly moveItem: (
    item: StatusOverviewItem,
    target: "current" | "next",
    focusKey?: string,
  ) => void;
  readonly confirmItem: (item: StatusOverviewItem) => void;
  readonly setItemStatus: (
    item: StatusOverviewItem,
    status: ItemWorkflowStatus,
    focusKey?: string,
    input?: ItemStatusInput,
  ) => Promise<string | null>;
  readonly setItemStages: (
    item: StatusOverviewItem,
    stageNames: readonly string[],
  ) => Promise<string | null>;
  readonly addItem: (target: StatusOverviewCreateTarget, text: string) => void;
  readonly planItem: (item: StatusOverviewItem) => void;
  readonly changeWeek: (week: "current" | "next") => void;
  readonly save: (updatedItem: KanbanItem) => void;
  readonly saveAndAddAnother: ((updatedItem: KanbanItem) => void) | undefined;
  readonly leave: () => void;
  readonly close: () => void;
}

export function useOverviewItemEditor(
  editor: ReadyEditor | null,
  model: StatusOverviewModel,
  reportId: string,
  output?: LeadStatusOverviewOutput,
): OverviewItemEditorResult {
  const locale = useAppLocale();
  const isReadOnly = editor?.view.viewModel.isReadOnly ?? true;
  const [dialog, setDialog] = useRetainedOverviewState("item", reportId);
  const [error, setError] = useState<string | null>(null);
  const recoveryReason = overviewEditorRecoveryReason(editor, dialog, model, locale);
  const startedAttempt = useRef<number | null>(null);
  const promotionAttempt = useRef<string | null>(null);
  const { createdFocus, requestCloseRef, keepFocus, rememberFocus } = useEditorFocus(
    dialog !== null,
  );
  const focusMoved = useOverviewMovedFocus();
  useOverviewSubmissionDriver({
    editor,
    dialog,
    recoveryReason,
    setDialog,
    startedAttempt,
    createdFocus,
  });
  const shared = { editor, dialog, isReadOnly, setDialog };
  const openers = {
    ...shared,
    model,
    output,
    rememberFocus,
    focusMoved,
    resetAttempt: () => {
      startedAttempt.current = null;
    },
  };
  const editOpeners = useOverviewEditOpeners(openers);
  const { addItem, planItem, changeWeek } = useOverviewCreateOpeners(openers);
  const saveContext = {
    ...shared,
    recoveryReason,
    setError,
    startedAttempt,
    promotionAttempt,
    locale,
  };
  const saveAndAddAnother =
    dialog?.mode === "create"
      ? (updatedItem: KanbanItem): void =>
          saveOverviewItem(saveContext, updatedItem, { addAnother: true })
      : undefined;
  const close = () => {
    closeOverviewDialog({ editor, dialog, recoveryReason, setDialog });
    startedAttempt.current = null;
    promotionAttempt.current = null;
    setError(null);
  };
  const details = useOverviewDetails(dialog, setDialog, close);
  return {
    dialog,
    requestCloseRef,
    restoreDialog: (saved: OverviewItemDialogState) => setDialog((current) => current ?? saved),
    ...details,
    error: error ?? overviewSaveFailure(editor, dialog, locale),
    recoveryReason,
    ...editOpeners,
    addItem,
    planItem,
    changeWeek,
    save: (updatedItem: KanbanItem) => saveOverviewItem(saveContext, updatedItem),
    saveAndAddAnother,
    leave: () => {
      if (dialog?.draftStore.isDirty() || dialog?.submission) return;
      keepFocus();
      setDialog(null);
      setError(null);
    },
    close,
  };
}

function useOverviewDetails(
  dialog: OverviewItemDialogState | null,
  setDialog: Dispatch<SetStateAction<OverviewItemDialogState | null>>,
  close: () => void,
) {
  const detailsOrigin = useRef<HTMLElement | null>(null);
  const dismissDetails = () => {
    if (!dialog?.detailsBaseline || dialog.submission) {
      close();
      return;
    }
    const { fields, statusChosen, week } = dialog.detailsBaseline;
    dialog.draftStore.restoreSnapshot(fields, statusChosen);
    setDialog((current) =>
      current === dialog
        ? { ...current, week, detailsOpen: false, detailsBaseline: undefined }
        : current,
    );
  };
  return {
    showDetails: (origin: HTMLElement) => {
      if (!dialog || dialog.detailsOpen) return;
      const detailsBaseline = {
        week: dialog.week,
        fields: dialog.draftStore.getSnapshot(),
        statusChosen: dialog.draftStore.isStatusChosen(),
      };
      detailsOrigin.current = origin;
      setDialog((current) =>
        current === dialog ? { ...current, detailsOpen: true, detailsBaseline } : current,
      );
    },
    dismissDetails,
    restoreDetailsFocus: () => {
      const origin = detailsOrigin.current;
      detailsOrigin.current = null;
      if (origin?.isConnected) origin.focus();
    },
  };
}

export function buildOverviewEditor(
  editor: ReadyEditor | null,
  editing: OverviewItemDialogState | null,
  {
    onSave,
    onSaveAndAddAnother,
    onCancel,
    onWeekChange,
    requestCloseRef,
  }: {
    onSave: (item: KanbanItem) => void;
    onSaveAndAddAnother?: ((item: KanbanItem) => void) | undefined;
    onCancel: () => void;
    onWeekChange: (week: "current" | "next") => void;
    requestCloseRef: RefObject<(() => void) | null>;
  },
): JSX.Element | undefined {
  if (!editor || !editing || editor.view.viewModel.isReadOnly) return undefined;
  if (editing.generation !== editor.generation) return undefined;
  const parent =
    editing.mode === "create"
      ? { kind: editing.target.unitKind, id: editing.target.unitId }
      : (editing.submission?.item.parent ?? editing.item.parent);
  if (parent.kind === "unresolved") return undefined;
  return (
    <OverviewEditorDialog
      editor={editor}
      dialog={editing}
      isReadOnly={false}
      saveDisabled={
        editing.submission?.discard != null ||
        (editing.mode === "edit" && editing.promotion?.pending === true) ||
        (editing.submission !== null &&
          editor.draft.autosave.state !== "error" &&
          (editor.draft.autosave.dirty ||
            editor.draft.autosave.isInFlight ||
            editor.draft.autosave.state === "pending" ||
            editor.draft.autosave.state === "saving"))
      }
      onSave={onSave}
      onSaveAndAddAnother={onSaveAndAddAnother}
      onCancel={onCancel}
      onWeekChange={editing.mode === "create" ? undefined : onWeekChange}
      requestCloseRef={requestCloseRef}
    />
  );
}

function useEditorFocus(open: boolean) {
  const createdFocus = useRef<OverviewCreatedFocus | null>(null);
  const requestCloseRef = useRef<(() => void) | null>(null);
  const keepOutsideFocus = useRef(false);
  const rememberFocus = useOverviewFocusReturn(open, createdFocus, keepOutsideFocus);
  return {
    createdFocus,
    requestCloseRef,
    keepFocus: () => {
      keepOutsideFocus.current = true;
    },
    rememberFocus,
  };
}
