import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  type KanbanItem,
  mapLeadItems,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

export { buildPriorPlanSeed } from "./overview-contextual-records";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

function authoredFields(item: KanbanItem) {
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

function projectedItems(editor: ReadyEditor, week: "current" | "next") {
  return week === "current"
    ? editor.view.viewModel.ownCurrentWeekItems
    : editor.view.viewModel.ownNextWeekItems;
}

// The confirmed identity of a create save, read from the persisted receipt.
// The dialog carries no stableId for a plain create, so the receipt is the
// only source for the item's own control.
export interface AcknowledgedOverviewItem {
  readonly stableId: string;
  readonly week: "current" | "next";
}

// The persisted receipt of exactly this dialog's armed save, or nothing.
function matchingReceipt(editor: ReadyEditor, dialog: OverviewItemDialogState) {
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

function findAcknowledgedItem(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale,
): AcknowledgedOverviewItem | undefined {
  const match = matchingReceipt(editor, dialog);
  if (!match) return undefined;
  const { submission, receipt, rows } = match;
  const identity = receipt.itemIdentities.find(
    (candidate) => candidate.clientId === submission.item.id,
  );
  if (!identity?.stableId) return undefined;
  const stableId = identity.stableId;
  const persisted = rows.find(
    (row) => row.id === identity.serverId && row.stableId?.localeCompare(stableId) === 0,
  );
  if (persisted?.type !== dialog.week) return undefined;
  const confirmed = mapLeadItems(
    { ...editor.draft.section, items: rows },
    dialog.week,
    locale,
  ).find((row) => row.id === identity.serverId);
  return confirmed && overviewItemFieldsUnchanged(submission.item, confirmed)
    ? { stableId, week: dialog.week }
    : undefined;
}

export function overviewSubmittedItemIsCurrent(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale = "en",
): boolean {
  const submitted = dialog.submission?.item;
  if (!submitted) return false;
  const item = editor.draft.section.items.find((row) =>
    dialog.mode === "edit" && dialog.stableId
      ? row.stableId === dialog.stableId
      : row.id === submitted.id,
  );
  if (item) {
    const current = projectedItems(editor, dialog.week).find((row) => row.id === item.id);
    return current ? overviewItemFieldsUnchanged(submitted, current) : false;
  }
  return dialog.mode === "create"
    ? findAcknowledgedItem(editor, dialog, locale) !== undefined
    : false;
}

export function overviewAcknowledgedItem(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale = "en",
): AcknowledgedOverviewItem | undefined {
  const acknowledged = findAcknowledgedItem(editor, dialog, locale);
  return acknowledged !== undefined && overviewSubmittedItemIsCurrent(editor, dialog, locale)
    ? acknowledged
    : undefined;
}

export function overviewItemFieldsUnchanged(before: KanbanItem, current: KanbanItem): boolean {
  return authoredFields(before) === authoredFields(current);
}

export function findOverviewDraftItem(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
): ReportSectionReadModel["items"][number] | undefined {
  if (dialog.mode === "create") return undefined;
  if (dialog.target.focusNextStep)
    return editor.draft.section.items.find((row) => row.id === dialog.target.recordId);
  return editor.draft.section.items.find((row) =>
    dialog.stableId ? row.stableId === dialog.stableId : row.id === dialog.target.recordId,
  );
}

const unconfirmed = "overview.recoverySubmittedNotConfirmed";
function reconciliationKey(conflict: boolean | undefined) {
  return conflict ? "overview.recoveryChangedWhileEditing" : unconfirmed;
}

function submissionScopeRecovery(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale,
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (dialog.generation !== editor.generation) return t("overview.recoveryDraftChanged");
  if (dialog.submission && dialog.submission.receiptScope !== editor.draft.receiptScope)
    return t("overview.recoveryActivationChanged");
  const recovery = editor.draft.saveRecovery;
  if (recovery?.phase === "reconciliation" && recovery.token === dialog.submission?.token)
    return t(reconciliationKey(recovery.versionConflict));
  return null;
}

function discardedSaveRecovery(dialog: OverviewItemDialogState, locale: AppLocale): string | null {
  return dialog.submission?.discard?.failed
    ? createTranslatorFor(locale, "leadErrors")("overview.recoveryRestoreNotConfirmed")
    : null;
}

function dialogParent(dialog: OverviewItemDialogState) {
  return dialog.mode === "create"
    ? { kind: dialog.target.unitKind, id: dialog.target.unitId }
    : (dialog.submission?.item.parent ?? dialog.item.parent);
}

function createRecoveryReason(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale,
): string | null {
  return dialog.submission && !overviewSubmittedItemIsCurrent(editor, dialog, locale)
    ? createTranslatorFor(locale, "leadErrors")(unconfirmed)
    : null;
}

function unitRecoveryReason(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  { model, locale }: { readonly model: StatusOverviewModel; readonly locale: AppLocale },
): string | null {
  const parent = dialogParent(dialog);
  if (
    parent.kind === "unresolved" ||
    !model.units.some(
      (unit) => unit.kind === parent.kind && unit.id === parent.id && !unit.historical,
    )
  )
    return createTranslatorFor(locale, "leadErrors")("overview.recoveryUnitUnavailable");
  if (dialog.mode === "create") return createRecoveryReason(editor, dialog, locale);
  return editedItemRecoveryReason(editor, dialog, { parent, locale });
}

interface OverviewEditorRecoveryReasonOptions {
  readonly model: StatusOverviewModel;
  readonly locale?: AppLocale | undefined;
}

export function overviewEditorRecoveryReason(
  editor: ReadyEditor | null,
  dialog: OverviewItemDialogState | null,
  { model, locale = "en" }: OverviewEditorRecoveryReasonOptions,
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (!dialog) return null;
  if (!editor || editor.view.viewModel.isReadOnly) return t("overview.recoveryNotEditable");
  const scopeRecovery = submissionScopeRecovery(editor, dialog, locale);
  if (scopeRecovery) return scopeRecovery;
  if (dialog.submission?.discard) return discardedSaveRecovery(dialog, locale);
  return unitRecoveryReason(editor, dialog, { model, locale });
}

function unsentEditRecoveryReason(
  dialog: Extract<OverviewItemDialogState, { mode: "edit" }>,
  current: KanbanItem | undefined,
  locale: AppLocale,
): string | null {
  const baseline = dialog.promotion?.sourceItem ?? dialog.item;
  return current && overviewItemFieldsUnchanged(baseline, current)
    ? null
    : createTranslatorFor(locale, "leadErrors")("overview.recoveryChangedWhileEditing");
}

function editedItemRecoveryReason(
  editor: ReadyEditor,
  dialog: Extract<OverviewItemDialogState, { mode: "edit" }>,
  {
    parent,
    locale,
  }: {
    readonly parent: { readonly kind: "product" | "activity"; readonly id: string };
    readonly locale: AppLocale;
  },
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  const item = findOverviewDraftItem(editor, dialog);
  const expectedWeek = dialog.submission ? dialog.week : dialog.target.source;
  if (item?.type !== expectedWeek) return t("overview.recoveryNotInSelectedWeek");
  const parentId = parent.kind === "product" ? item.projectId : item.activityId;
  if (parentId !== parent.id) return t("overview.recoveryMovedUnit");
  const current = projectedItems(editor, expectedWeek).find((row) => row.id === item.id);
  return dialog.submission
    ? submittedEditRecoveryReason(dialog, current, locale)
    : unsentEditRecoveryReason(dialog, current, locale);
}

function submittedEditRecoveryReason(
  dialog: Extract<OverviewItemDialogState, { mode: "edit" }>,
  current: KanbanItem | undefined,
  locale: AppLocale,
): string | null {
  return current &&
    dialog.submission &&
    overviewItemFieldsUnchanged(dialog.submission.item, current)
    ? null
    : createTranslatorFor(locale, "leadErrors")(unconfirmed);
}

function canReadRevision(editor: ReadyEditor, dialog: OverviewItemDialogState) {
  if (editor.view.viewModel.isReadOnly || dialog.generation !== editor.generation) return false;
  if (!dialog.submission) return true;
  const saved = editor.draft.saveRecovery;
  return (
    saved?.token === dialog.submission.token &&
    saved.versionConflict &&
    editor.draft.version > saved.expectedVersion
  );
}

export function latestEditableRow(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
): { item: KanbanItem; week: "current" | "next" } | undefined {
  if (!canReadRevision(editor, dialog)) return undefined;
  const row = findOverviewDraftItem(editor, dialog);
  if (!row) return undefined;
  const week = row.type;
  const item = projectedItems(editor, week).find((candidate) => candidate.id === row.id);
  return item ? { item, week } : undefined;
}
