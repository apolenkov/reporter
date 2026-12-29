import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type { DraftPatch, KanbanItem } from "../../../../../report-sections";
import {
  findEditableItem,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import {
  overviewItemFieldsUnchanged,
  overviewSubmittedItemIsCurrent,
} from "../overview-editor-recovery/overview-editor-recovery";
import { restorePatchFor } from "../overview-record-state/overview-save-restore";
import { retryOriginalSave } from "../overview-record-state/overview-save-retry";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import { applyDraftChange, carriedConfirmPatch } from "./overview-persist-change";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;
type DialogSetter = (
  next:
    | OverviewItemDialogState
    | null
    | ((current: OverviewItemDialogState | null) => OverviewItemDialogState | null),
) => void;

interface SaveContext {
  readonly editor: ReadyEditor | null;
  readonly dialog: OverviewItemDialogState | null;
  readonly isReadOnly: boolean;
  readonly recoveryReason: string | null;
  readonly setDialog: DialogSetter;
  readonly setError: (error: string | null) => void;
  readonly startedAttempt: { current: number | null };
  readonly promotionAttempt: { current: string | null };
  readonly locale?: AppLocale | undefined;
}

function finishPromotion(setDialog: DialogSetter, commandId: string): void {
  setDialog((current) =>
    current?.mode === "edit" && current.promotion?.commandId === commandId ? null : current,
  );
}

function retainFailedPromotion(setDialog: DialogSetter, commandId: string): void {
  setDialog((current) => {
    if (current?.mode !== "edit" || current.promotion?.commandId !== commandId) return current;
    return {
      ...current,
      promotion: { ...current.promotion, pending: false },
    };
  });
}

type EditDialog = Extract<OverviewItemDialogState, { mode: "edit" }>;

interface PromotionSend {
  readonly dialog: EditDialog;
  readonly stableId: string;
  readonly promotion: NonNullable<EditDialog["promotion"]>;
}

function sendPromotion(
  context: SaveContext,
  editor: ReadyEditor,
  { dialog, stableId, promotion }: PromotionSend,
): void {
  const { promotionAttempt } = context;
  const t = createTranslatorFor(context.locale ?? "en", "leadErrors");
  void editor.outcomes
    .promote(
      {
        recordId: dialog.target.recordId,
        commandId: promotion.commandId,
        target: promotion.target,
      },
      stableId,
    )
    .then(() => {
      finishPromotion(context.setDialog, promotion.commandId);
    })
    .catch((error_: unknown) => {
      context.setError(error_ instanceof Error ? error_.message : t("overview.itemMoveRetained"));
      retainFailedPromotion(context.setDialog, promotion.commandId);
    })
    .finally(() => {
      if (promotionAttempt.current === promotion.commandId) promotionAttempt.current = null;
    });
}

function submitPromotion(context: SaveContext, dialog: EditDialog): void {
  const { promotion } = dialog;
  if (!promotion) return;
  const { editor, promotionAttempt } = context;
  if (promotion.pending || promotionAttempt.current === promotion.commandId) return;
  const t = createTranslatorFor(context.locale ?? "en", "leadErrors");
  if (!editor || !dialog.stableId || !editor.outcomes.canExecute) {
    context.setError(editor?.outcomes.blockedReason ?? t("overview.moveNotSaved"));
    return;
  }
  promotionAttempt.current = promotion.commandId;
  context.setError(null);
  context.setDialog({
    ...dialog,
    promotion: { ...promotion, pending: true },
  });
  sendPromotion(context, editor, { dialog, stableId: dialog.stableId, promotion });
}

interface SaveOptions {
  readonly addAnother?: boolean | undefined;
}

interface OpenEditor {
  readonly editor: ReadyEditor;
  readonly dialog: OverviewItemDialogState;
}

function armDraftSave(
  context: SaveContext,
  { editor, dialog }: OpenEditor,
  payload: {
    item: KanbanItem;
    restore: DraftPatch | null;
    options?: SaveOptions | undefined;
  },
): void {
  context.setError(null);
  context.setDialog({
    ...dialog,
    submission: {
      attempt: (dialog.submission?.attempt ?? 0) + 1,
      token: crypto.randomUUID(),
      receiptScope: editor.draft.receiptScope,
      item: payload.item,
      restore: payload.restore,
      inputSnapshot: dialog.draftStore.getSnapshot(),
      lastSavedAtBefore: editor.draft.autosave.lastSavedAt,
      draftVersionBefore: editor.draft.version,
      saveReceiptSequenceBefore: editor.draft.lastSaveReceipt?.sequence ?? 0,
      saveArmed: false,
      activityObserved: false,
      addAnother: payload.options?.addAnother,
    },
  });
}

// A next-step edit keeps the row's other fields.
function editedResult({ editor, dialog }: OpenEditor, item: KanbanItem): KanbanItem {
  return dialog.mode === "edit" && dialog.target.focusNextStep
    ? {
        ...(findEditableItem(editor, dialog.target) ?? item),
        nextStepText: item.nextStepText ?? null,
      }
    : item;
}

function isUnchangedRetry(
  { editor, dialog }: OpenEditor,
  updatedItem: KanbanItem,
  locale: AppLocale,
): boolean {
  return (
    dialog.submission !== null &&
    overviewSubmittedItemIsCurrent(editor, dialog, locale) &&
    overviewItemFieldsUnchanged(dialog.submission.item, updatedItem)
  );
}

function submitDraftUpdate(
  context: SaveContext,
  open: OpenEditor,
  submission: { item: KanbanItem; options?: SaveOptions | undefined },
): void {
  const { editor, dialog } = open;
  const locale = context.locale ?? "en";
  const updatedItem = editedResult(open, submission.item);
  const retrying = isUnchangedRetry(open, updatedItem, locale);
  const submittedItem =
    dialog.mode === "create" && dialog.submission
      ? { ...updatedItem, id: dialog.submission.item.id }
      : updatedItem;
  const restore = restorePatchFor(editor, dialog);
  const error = retrying ? null : applyDraftChange(editor, dialog, { item: submittedItem, locale });
  if (error) {
    context.setError(error);
    return;
  }
  armDraftSave(context, open, {
    item: submittedItem,
    restore,
    options: submission.options,
  });
}

// A retry, a blocked editor and a promotion each replace the ordinary draft write.
function handledWithoutDraftWrite(context: SaveContext, { editor, dialog }: OpenEditor): boolean {
  if (dialog.submission) {
    retryOriginalSave(context, editor, {
      token: dialog.submission.token,
      locale: context.locale ?? "en",
    });
    return true;
  }
  if (context.recoveryReason) {
    context.setError(context.recoveryReason);
    return true;
  }
  if (dialog.mode === "edit" && dialog.promotion) {
    submitPromotion(context, dialog);
    return true;
  }
  return false;
}

// A carried item still writes on Save: the confirmation patch that clears
// carriedOver must ride along even when no field changed.
function needsNoWrite({ editor, dialog }: OpenEditor, updatedItem: KanbanItem): boolean {
  const unchanged =
    dialog.mode === "edit" &&
    dialog.week === dialog.target.source &&
    overviewItemFieldsUnchanged(dialog.item, updatedItem);
  return unchanged && carriedConfirmPatch(editor, dialog) === null;
}

function closeWithoutWrite(context: SaveContext): void {
  const { startedAttempt } = context;
  startedAttempt.current = null;
  context.setDialog(null);
  context.setError(null);
}

export function saveOverviewItem(
  context: SaveContext,
  updatedItem: KanbanItem,
  options?: SaveOptions,
): void {
  const { dialog, editor } = context;
  if (!editor || !dialog || context.isReadOnly) return;
  const open = { editor, dialog };
  if (handledWithoutDraftWrite(context, open)) return;
  if (needsNoWrite(open, updatedItem)) {
    closeWithoutWrite(context);
    return;
  }
  submitDraftUpdate(context, open, { item: updatedItem, options });
}

export function overviewMoveEditorItem(
  editor: ReadyEditor,
  item: {
    readonly text: string;
    readonly editTarget: NonNullable<Parameters<typeof findEditableItem>[1]>;
  },
  target: "current" | "next",
): { readonly item?: KanbanItem; readonly promotion?: "current" } {
  const sourceRecord = editor.draft.section.items.find(
    (row) => row.id === item.editTarget.recordId,
  );
  const sourceItem = findEditableItem(editor, item.editTarget);
  if (!sourceRecord || !sourceItem) return {};
  if (item.editTarget.focusNextStep && target === "current") {
    return {
      item: { ...sourceItem, text: item.text, nextStepText: null },
      promotion: target,
    };
  }
  return {};
}
