import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type { DraftPatch, KanbanItem } from "../../../../../report-sections";
import { buildConfirmCarriedItemPatch, buildMoveItemPatch } from "../../../../../report-sections";
import {
  buildStatusOverviewCreatePatch,
  buildStatusOverviewItemPatch,
  findEditableItem,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import {
  findOverviewDraftItem,
  overviewItemFieldsUnchanged,
  overviewSubmittedItemIsCurrent,
} from "../overview-active-record/overview-editor-recovery";
import { restorePatchFor } from "../overview-record-state/overview-save-restore";
import { retryOriginalSave } from "../overview-record-state/overview-save-retry";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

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

function buildLatestOverviewPatch(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  updatedItem: KanbanItem,
): DraftPatch | null {
  const current = editor.view.viewModel.ownCurrentWeekItems;
  const next = editor.view.viewModel.ownNextWeekItems;
  if (dialog.mode === "create") {
    const submittedId = dialog.submission?.item.id;
    return submittedId
      ? buildStatusOverviewItemPatch(
          { source: dialog.week, recordId: submittedId },
          current,
          next,
          { ...updatedItem, id: submittedId },
        )
      : buildStatusOverviewCreatePatch(
          { ...dialog.target, source: dialog.week },
          current,
          next,
          updatedItem,
        );
  }
  const row = findOverviewDraftItem(editor, dialog);
  if (!row?.id) return null;
  const { id, type: source } = row;
  if (dialog.target.focusNextStep)
    return {
      kind: "item-patch",
      itemId: id,
      patch: { nextStepText: updatedItem.nextStepText ?? null },
    };
  return buildStatusOverviewItemPatch({ ...dialog.target, recordId: id, source }, current, next, {
    ...updatedItem,
    id,
  });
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

function submitPromotion(
  context: SaveContext,
  dialog: Extract<OverviewItemDialogState, { mode: "edit" }>,
): void {
  const promotion = dialog.promotion;
  if (!promotion) return;
  if (promotion.pending || context.promotionAttempt.current === promotion.commandId) return;
  const editor = context.editor;
  const t = createTranslatorFor(context.locale ?? "en", "leadErrors");
  if (!editor || !dialog.stableId || !editor.outcomes.canExecute) {
    context.setError(editor?.outcomes.blockedReason ?? t("overview.moveNotSaved"));
    return;
  }
  context.promotionAttempt.current = promotion.commandId;
  context.setError(null);
  context.setDialog({
    ...dialog,
    promotion: { ...promotion, pending: true },
  });
  void editor.outcomes
    .promote(
      {
        recordId: dialog.target.recordId,
        commandId: promotion.commandId,
        target: promotion.target,
      },
      dialog.stableId,
    )
    .then(() => finishPromotion(context.setDialog, promotion.commandId))
    .catch((error_: unknown) => {
      context.setError(error_ instanceof Error ? error_.message : t("overview.itemMoveRetained"));
      retainFailedPromotion(context.setDialog, promotion.commandId);
    })
    .finally(() => {
      if (context.promotionAttempt.current === promotion.commandId)
        context.promotionAttempt.current = null;
    });
}

// Saving a carried Current item through the canonical editor confirms it for
// the week: the existing confirmation patch clears carriedOver on the same
// draft write, even when the lead changed no other field.
function carriedConfirmPatch(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
): DraftPatch | null {
  if (dialog.mode !== "edit" || dialog.target.focusNextStep) return null;
  const itemId = findOverviewDraftItem(editor, dialog)?.id;
  return itemId ? buildConfirmCarriedItemPatch(editor.draft.section, itemId) : null;
}

function applyDraftChange(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  submittedItem: KanbanItem,
  locale: AppLocale,
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  const currentItem = dialog.mode === "edit" ? findOverviewDraftItem(editor, dialog) : null;
  const itemId = currentItem?.id ?? null;
  const confirmPatch = carriedConfirmPatch(editor, dialog);
  const moving = dialog.mode === "edit" && currentItem?.type !== dialog.week;
  const movePatch =
    moving && itemId ? buildMoveItemPatch(editor.draft.section, itemId, dialog.week) : null;
  if (moving && !movePatch) return t("overview.itemCannotMove");
  const patch = buildLatestOverviewPatch(editor, dialog, submittedItem);
  if (!patch) return t("overview.updateUnavailableTextKept");
  editor.draft.apply(patch);
  if (confirmPatch) editor.draft.apply(confirmPatch);
  if (movePatch) editor.draft.apply(movePatch);
  return null;
}

interface SaveOptions {
  readonly addAnother?: boolean | undefined;
}

function armDraftSave(
  context: SaveContext,
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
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

function submitDraftUpdate(
  context: SaveContext,
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  submission: { item: KanbanItem; options?: SaveOptions | undefined },
): void {
  const updatedItem =
    dialog.mode === "edit" && dialog.target.focusNextStep
      ? {
          ...(findEditableItem(editor, dialog.target) ?? submission.item),
          nextStepText: submission.item.nextStepText ?? null,
        }
      : submission.item;
  const retrying =
    dialog.submission !== null &&
    overviewSubmittedItemIsCurrent(editor, dialog, context.locale ?? "en") &&
    overviewItemFieldsUnchanged(dialog.submission.item, updatedItem);
  const submittedItem =
    dialog.mode === "create" && dialog.submission
      ? { ...updatedItem, id: dialog.submission.item.id }
      : updatedItem;
  const restore = restorePatchFor(editor, dialog);
  const error = retrying
    ? null
    : applyDraftChange(editor, dialog, submittedItem, context.locale ?? "en");
  if (error) {
    context.setError(error);
    return;
  }
  armDraftSave(context, editor, dialog, {
    item: submittedItem,
    restore,
    options: submission.options,
  });
}

export function saveOverviewItem(
  context: SaveContext,
  updatedItem: KanbanItem,
  options?: SaveOptions,
): void {
  const { dialog, editor } = context;
  if (!editor || !dialog || context.isReadOnly) return;
  if (dialog.submission) {
    retryOriginalSave(context, editor, dialog.submission.token, context.locale ?? "en");
    return;
  }
  if (context.recoveryReason) {
    context.setError(context.recoveryReason);
    return;
  }
  if (dialog.mode === "edit" && dialog.promotion) {
    submitPromotion(context, dialog);
    return;
  }
  const unchanged =
    dialog.mode === "edit" &&
    dialog.week === dialog.target.source &&
    overviewItemFieldsUnchanged(dialog.item, updatedItem);
  // A carried item still writes on Save: the confirmation patch that clears
  // carriedOver must ride along even when no field changed.
  if (unchanged && carriedConfirmPatch(editor, dialog) === null) {
    context.startedAttempt.current = null;
    context.setDialog(null);
    context.setError(null);
    return;
  }
  submitDraftUpdate(context, editor, dialog, { item: updatedItem, options });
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
