import type { ItemWorkflowStatus, LeadStatusOverviewOutput } from "@weeklyreport/shared";
import { type Dispatch, type RefObject, type SetStateAction, useRef, useState } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { useAppLocale } from "../../../../../../i18n/provider";
import {
  type KanbanItem,
  type SetStatusOptions,
  type StatusOverviewCreateTarget,
  type StatusOverviewEditTarget,
  type StatusOverviewItem,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import {
  latestRevision,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { overviewEditorRecoveryReason } from "../overview-editor-recovery/overview-editor-recovery";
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
  readonly openLatest: (() => void) | undefined;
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
    options?: SetStatusOptions,
  ) => Promise<string | null>;
  readonly setItemStages: (
    item: StatusOverviewItem,
    stageNames: readonly string[],
  ) => Promise<string | null>;
  readonly addItem: (target: StatusOverviewCreateTarget, text: string) => boolean;
  readonly planItem: (item: StatusOverviewItem) => void;
  readonly save: (updatedItem: KanbanItem) => void;
  readonly saveAndAddAnother: ((updatedItem: KanbanItem) => void) | undefined;
  readonly leave: () => void;
  readonly close: () => void;
}

interface OverviewItemSource {
  readonly reportId: string;
  readonly output?: LeadStatusOverviewOutput | undefined;
}

// What the running save attempt and promotion have already started.
function useAttemptRefs() {
  const startedAttempt = useRef<number | null>(null);
  const promotionAttempt = useRef<string | null>(null);
  const resetAttempt = () => {
    startedAttempt.current = null;
  };
  const resetAllAttempts = () => {
    resetAttempt();
    promotionAttempt.current = null;
  };
  return { startedAttempt, promotionAttempt, resetAttempt, resetAllAttempts };
}

interface ItemDialog {
  readonly editor: ReadyEditor | null;
  readonly dialog: OverviewItemDialogState | null;
  readonly recoveryReason: string | null;
  readonly setDialog: Dispatch<SetStateAction<OverviewItemDialogState | null>>;
  readonly locale: AppLocale;
  readonly isReadOnly: boolean;
  readonly error: string | null;
  readonly setError: Dispatch<SetStateAction<string | null>>;
  readonly startedAttempt: RefObject<number | null>;
  readonly promotionAttempt: RefObject<string | null>;
  readonly resetAttempt: () => void;
  readonly resetAllAttempts: () => void;
  readonly requestCloseRef: RefObject<(() => void) | null>;
  readonly keepFocus: () => void;
  readonly rememberFocus: (explicitOriginKey?: string) => void;
  readonly focusMoved: (identity: string | null) => void;
}

// The dialog with its attempt bookkeeping and the submission driver.
function useItemDialog(
  editor: ReadyEditor | null,
  model: StatusOverviewModel,
  reportId: string,
): ItemDialog {
  const locale = useAppLocale();
  const isReadOnly = editor?.view.viewModel.isReadOnly ?? true;
  const [dialog, setDialog] = useRetainedOverviewState("item", reportId);
  const [error, setError] = useState<string | null>(null);
  const recoveryReason = overviewEditorRecoveryReason(editor, dialog, { model, locale });
  const attempts = useAttemptRefs();
  const { createdFocus, ...focus } = useEditorFocus(dialog !== null);
  const focusMoved = useOverviewMovedFocus();
  const submissionCtx = { editor, dialog, recoveryReason, setDialog, locale };
  const { startedAttempt } = attempts;
  useOverviewSubmissionDriver({ ...submissionCtx, startedAttempt, createdFocus });
  return {
    ...submissionCtx,
    isReadOnly,
    error,
    setError,
    ...attempts,
    ...focus,
    focusMoved,
  };
}

function useItemOpeners(
  state: ItemDialog,
  model: StatusOverviewModel,
  output: LeadStatusOverviewOutput | undefined,
) {
  const { editor, dialog, isReadOnly, setDialog, rememberFocus, focusMoved } = state;
  const openers = {
    editor,
    dialog,
    isReadOnly,
    setDialog,
    model,
    output,
    rememberFocus,
    focusMoved,
    resetAttempt: state.resetAttempt,
  };
  const editOpeners = useOverviewEditOpeners(openers);
  const { addItem, planItem } = useOverviewCreateOpeners(openers);
  return { ...editOpeners, addItem, planItem };
}

function itemSaveActions(state: ItemDialog) {
  const { editor, dialog, isReadOnly, setDialog, recoveryReason, setError, locale } = state;
  const saveContext = {
    editor,
    dialog,
    isReadOnly,
    setDialog,
    recoveryReason,
    setError,
    startedAttempt: state.startedAttempt,
    promotionAttempt: state.promotionAttempt,
    locale,
  };
  const saveAndAddAnother =
    dialog?.mode === "create"
      ? (updatedItem: KanbanItem): void => {
          saveOverviewItem(saveContext, updatedItem, { addAnother: true });
        }
      : undefined;
  return {
    save: (updatedItem: KanbanItem) => {
      saveOverviewItem(saveContext, updatedItem);
    },
    saveAndAddAnother,
  };
}

function itemCloseActions(state: ItemDialog) {
  const { dialog, setDialog, setError } = state;
  return {
    leave: () => {
      if (dialog?.draftStore.isDirty() || dialog?.submission) return;
      state.keepFocus();
      setDialog(null);
      setError(null);
    },
    close: () => {
      closeOverviewDialog(state);
      state.resetAllAttempts();
      setError(null);
    },
  };
}

export function useOverviewItemEditor(
  editor: ReadyEditor | null,
  model: StatusOverviewModel,
  { reportId, output }: OverviewItemSource,
): OverviewItemEditorResult {
  const state = useItemDialog(editor, model, reportId);
  const { dialog, setDialog } = state;
  const openers = useItemOpeners(state, model, output);
  const closing = itemCloseActions(state);
  const details = useOverviewDetails(dialog, setDialog, closing.close);
  return {
    dialog,
    requestCloseRef: state.requestCloseRef,
    restoreDialog: (saved: OverviewItemDialogState) => {
      if (!dialog && saved.mode === "create") {
        const { unitKind, unitId, source } = saved.target;
        state.rememberFocus(`add:${unitKind}:${unitId}${source === "next" ? ":next" : ""}`);
      }
      setDialog((current) => current ?? saved);
    },
    ...details,
    openLatest: latestRevision(state),
    error: state.error ?? overviewSaveFailure(editor, dialog, state.locale),
    recoveryReason: state.recoveryReason,
    ...openers,
    ...itemSaveActions(state),
    ...closing,
  };
}

function detailsDismissal(
  dialog: OverviewItemDialogState | null,
  setDialog: Dispatch<SetStateAction<OverviewItemDialogState | null>>,
  close: () => void,
) {
  return () => {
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
}

function captureDetails(dialog: OverviewItemDialogState) {
  return {
    week: dialog.week,
    fields: dialog.draftStore.getSnapshot(),
    statusChosen: dialog.draftStore.isStatusChosen(),
  };
}

function useOverviewDetails(
  dialog: OverviewItemDialogState | null,
  setDialog: Dispatch<SetStateAction<OverviewItemDialogState | null>>,
  close: () => void,
) {
  const detailsOrigin = useRef<HTMLElement | null>(null);
  return {
    showDetails: (origin: HTMLElement) => {
      if (!dialog || dialog.detailsOpen) return;
      const detailsBaseline = captureDetails(dialog);
      detailsOrigin.current = origin;
      setDialog((current) =>
        current === dialog ? { ...current, detailsOpen: true, detailsBaseline } : current,
      );
    },
    dismissDetails: () => {
      detailsDismissal(dialog, setDialog, close)();
      if (dialog?.surface === "record") {
        const origin = detailsOrigin.current;
        // The discard confirmation releases its focus trap after unmount.
        requestAnimationFrame(() => origin?.focus());
      }
    },
    restoreDetailsFocus: () => {
      const origin = detailsOrigin.current;
      detailsOrigin.current = null;
      if (origin?.isConnected) origin.focus();
    },
  };
}

function useEditorFocus(open: boolean) {
  const createdFocus = useRef<OverviewCreatedFocus | null>(null);
  const requestCloseRef = useRef<(() => void) | null>(null);
  const keepOutsideFocus = useRef(false);
  const rememberFocus = useOverviewFocusReturn(open, {
    takeCreated: () => {
      const created = createdFocus.current;
      createdFocus.current = null;
      return created;
    },
    takeKeepOutside: () => {
      const keep = keepOutsideFocus.current;
      keepOutsideFocus.current = false;
      return keep;
    },
  });
  return {
    createdFocus,
    requestCloseRef,
    keepFocus: () => {
      keepOutsideFocus.current = true;
    },
    rememberFocus,
  };
}
