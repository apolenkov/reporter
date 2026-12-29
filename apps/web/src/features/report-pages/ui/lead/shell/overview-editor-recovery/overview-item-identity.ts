import type { AppLocale } from "../../../../../../i18n/config";
import { type KanbanItem, mapLeadItems } from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

export type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

type Submission = NonNullable<OverviewItemDialogState["submission"]>;
type SaveReceipt = NonNullable<ReadyEditor["draft"]["lastSaveReceipt"]>;

interface ReceiptMatch {
  readonly submission: Submission;
  readonly receipt: SaveReceipt;
  readonly rows: NonNullable<SaveReceipt["persistedItems"]>;
}

// The dialog carries no stableId for a plain create, so the confirmed identity
// of a save comes only from the persisted receipt.
export interface AcknowledgedOverviewItem {
  readonly stableId: string;
  readonly week: "current" | "next";
}

// The live draft row a confirmed save left behind, together with the receipt
// evidence that links it to this dialog's save.
export interface LiveReceiptRow {
  readonly match: ReceiptMatch;
  readonly row: ReadyEditor["draft"]["section"]["items"][number];
  readonly serverId: string;
  readonly stableId: string;
}

function authoredFields(item: KanbanItem): string {
  return JSON.stringify({
    text: item.text,
    tag: item.tag ?? "general",
    nextStepText: item.nextStepText ?? null,
    status: item.status,
    parent: item.parent,
    stageNames: item.stageNames,
    priorityRank: item.priorityRank ?? null,
    pausedReason: item.pausedReason ?? null,
  });
}

// True when every authored field of the two rows is identical.
export function fieldsUnchanged(before: KanbanItem, current: KanbanItem): boolean {
  return authoredFields(before) === authoredFields(current);
}

// The kanban rows the overview projects for one week of this editor.
export function projectedItems(
  editor: ReadyEditor,
  week: "current" | "next",
): readonly KanbanItem[] {
  return week === "current"
    ? editor.view.viewModel.ownCurrentWeekItems
    : editor.view.viewModel.ownNextWeekItems;
}

// The persisted receipt of exactly this dialog's armed save, or nothing.
function matchingReceipt(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
): ReceiptMatch | undefined {
  const submission = dialog.submission;
  const receipt = editor.draft.lastSaveReceipt;
  if (
    !submission?.saveArmed ||
    !receipt?.persistedItems ||
    dialog.generation !== editor.generation ||
    receipt.scope !== submission.receiptScope ||
    receipt.scope !== editor.draft.receiptScope ||
    receipt.attemptToken !== submission.token ||
    receipt.sequence <= submission.saveReceiptSequenceBefore ||
    receipt.generation !== dialog.generation ||
    receipt.reportSectionId !== editor.draft.section.reportSectionId ||
    receipt.version <= submission.draftVersionBefore
  )
    return undefined;
  return { submission, receipt, rows: receipt.persistedItems };
}

function confirmedIdentity(match: ReceiptMatch, week: "current" | "next", stableId: string) {
  const persisted = match.rows.find(
    (row) => row.type === week && row.stableId?.localeCompare(stableId) === 0,
  );
  if (!persisted) return undefined;
  return match.receipt.itemIdentities.find(
    (identity) => identity.serverId === persisted.id && identity.stableId === stableId,
  );
}

// A quick status save can replace the row id while the editor is open, and a
// new row has only its client id until the server acknowledges it.
function submittedIdentity(dialog: OverviewItemDialogState, match: ReceiptMatch) {
  const { receipt, submission } = match;
  if (dialog.mode === "edit" && dialog.stableId) {
    if (submission.item.stableId !== dialog.stableId) return undefined;
    return confirmedIdentity(match, dialog.week, dialog.stableId);
  }
  return receipt.itemIdentities.find((row) => row.clientId === submission.item.id);
}

// The live row the confirmed save left in the draft. Once the id is replaced,
// only a verified receipt plus a really persisted row with the same id,
// stableId and week link it; a deleted or moved row never matches.
export function receiptLiveRow(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
): LiveReceiptRow | undefined {
  const match = matchingReceipt(editor, dialog);
  if (!match) return undefined;
  const identity = submittedIdentity(dialog, match);
  const serverId = identity?.serverId;
  const stableId = identity?.stableId;
  if (!serverId || !stableId) return undefined;
  const saved = match.rows.find(
    (row) =>
      row.id === serverId &&
      row.stableId?.localeCompare(stableId) === 0 &&
      row.type === dialog.week,
  );
  if (!saved) return undefined;
  const row = editor.draft.section.items.find(
    (candidate) =>
      candidate.id === serverId &&
      candidate.stableId === stableId &&
      candidate.type === dialog.week,
  );
  return row ? { match, row, serverId, stableId } : undefined;
}

// Nothing is acknowledged unless both the persisted row and the live row of
// this week still carry the submitted fields unchanged.
export function acknowledgedOverviewItem(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale,
): AcknowledgedOverviewItem | undefined {
  const found = receiptLiveRow(editor, dialog);
  if (!found) return undefined;
  const { match, row, serverId, stableId } = found;
  const confirmed = mapLeadItems(
    { ...editor.draft.section, items: match.rows },
    dialog.week,
    locale,
  ).find((candidate) => candidate.id === serverId);
  const current = projectedItems(editor, dialog.week).find((candidate) => candidate.id === row.id);
  return confirmed &&
    current &&
    fieldsUnchanged(match.submission.item, confirmed) &&
    fieldsUnchanged(match.submission.item, current)
    ? { stableId, week: dialog.week }
    : undefined;
}
