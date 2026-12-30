import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  applyDraftPatch,
  buildConfirmCarriedItemPatch,
  buildMoveItemPatch,
  type DraftPatch,
  type KanbanItem,
} from "../../../../../report-sections";
import {
  buildStatusOverviewCreatePatch,
  buildStatusOverviewItemPatch,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { findOverviewDraftItem } from "../overview-editor-recovery/overview-editor-recovery";
import { type UndoTarget, workSignature } from "../overview-record-state/overview-undo";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

type Until = (predicate: (editor: ReadyEditor) => boolean) => Promise<ReadyEditor | null>;

async function saveAndConfirm(adopted: ReadyEditor, receiptScope: string, until: Until) {
  const token = crypto.randomUUID();
  const result = await adopted.draft.savePersisted(token);
  if (result.status !== "accepted") {
    adopted.draft.abandonPersisted(token);
    return null;
  }
  return until(
    (next) =>
      next.draft.receiptScope === receiptScope &&
      next.draft.lastSaveReceipt?.attemptToken === token,
  );
}

// Both the persisted receipt and the draft that adopted it must show the change.
function holdsChange(confirmed: ReadyEditor, target: UndoTarget, expected: string): boolean {
  const receipt = confirmed.draft.lastSaveReceipt;
  if (!receipt?.persistedItems || !receipt.persistedRisks || !receipt.persistedDecisions)
    return false;
  const persisted = {
    ...confirmed.draft.section,
    items: receipt.persistedItems,
    risks: receipt.persistedRisks,
    decisions: receipt.persistedDecisions,
  };
  return (
    workSignature(persisted, target) === expected &&
    workSignature(confirmed.draft.section, target) === expected
  );
}

interface PersistOverviewChangeOptions {
  readonly patch: DraftPatch;
  readonly until: Until;
}

export async function persistOverviewChange(
  ready: ReadyEditor,
  target: UndoTarget,
  { patch, until }: PersistOverviewChangeOptions,
): Promise<string | false> {
  const { draft } = ready;
  const expected = workSignature(applyDraftPatch(draft.section, patch), target);
  if (expected === workSignature(draft.section, target)) return false;
  draft.apply(patch);
  const adopted = await until(
    (next) =>
      next.draft.receiptScope === draft.receiptScope &&
      workSignature(next.draft.section, target) === expected,
  );
  if (!adopted) return false;
  const confirmed = await saveAndConfirm(adopted, draft.receiptScope, until);
  return confirmed && holdsChange(confirmed, target, expected) ? expected : false;
}

function createModePatch(
  editor: ReadyEditor,
  dialog: Extract<OverviewItemDialogState, { mode: "create" }>,
  updatedItem: KanbanItem,
): DraftPatch | null {
  const current = editor.view.viewModel.ownCurrentWeekItems;
  const next = editor.view.viewModel.ownNextWeekItems;
  const submittedId = dialog.submission?.item.id;
  return submittedId
    ? buildStatusOverviewItemPatch({ source: dialog.week, recordId: submittedId }, current, {
        nextItems: next,
        updatedItem: {
          ...updatedItem,
          id: submittedId,
        },
      })
    : buildStatusOverviewCreatePatch({ ...dialog.target, source: dialog.week }, current, {
        nextItems: next,
        createdItem: updatedItem,
      });
}

function buildLatestOverviewPatch(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  updatedItem: KanbanItem,
): DraftPatch | null {
  if (dialog.mode === "create") return createModePatch(editor, dialog, updatedItem);
  const row = findOverviewDraftItem(editor, dialog);
  if (!row?.id) return null;
  const { id, type: source } = row;
  if (dialog.target.focusNextStep)
    return {
      kind: "item-patch",
      itemId: id,
      patch: { nextStepText: updatedItem.nextStepText ?? null },
    };
  return buildStatusOverviewItemPatch(
    { ...dialog.target, recordId: id, source },
    editor.view.viewModel.ownCurrentWeekItems,
    { nextItems: editor.view.viewModel.ownNextWeekItems, updatedItem: { ...updatedItem, id } },
  );
}

// Saving a carried Current item through the canonical editor confirms it for
// the week: the existing confirmation patch clears carriedOver on the same
// draft write, even when the lead changed no other field.
export function carriedConfirmPatch(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
): DraftPatch | null {
  if (dialog.mode !== "edit" || dialog.target.focusNextStep) return null;
  const itemId = findOverviewDraftItem(editor, dialog)?.id;
  return itemId ? buildConfirmCarriedItemPatch(editor.draft.section, itemId) : null;
}

function weekMove(editor: ReadyEditor, dialog: OverviewItemDialogState) {
  const currentItem = dialog.mode === "edit" ? findOverviewDraftItem(editor, dialog) : null;
  const itemId = currentItem?.id ?? null;
  const moving = dialog.mode === "edit" && currentItem?.type !== dialog.week;
  const patch =
    moving && itemId ? buildMoveItemPatch(editor.draft.section, itemId, dialog.week) : null;
  return { blocked: moving && !patch, patch };
}

// Applies the editor's result to the draft; a returned text says why it could not.
export function applyDraftChange(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  { item, locale }: { readonly item: KanbanItem; readonly locale: AppLocale },
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  const confirmPatch = carriedConfirmPatch(editor, dialog);
  const move = weekMove(editor, dialog);
  if (move.blocked) return t("overview.itemCannotMove");
  const patch = buildLatestOverviewPatch(editor, dialog, item);
  if (!patch) return t("overview.updateUnavailableTextKept");
  editor.draft.apply(patch);
  if (confirmPatch) editor.draft.apply(confirmPatch);
  if (move.patch) editor.draft.apply(move.patch);
  return null;
}
