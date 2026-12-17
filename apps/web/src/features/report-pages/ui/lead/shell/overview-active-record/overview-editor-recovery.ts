import type { LeadStatusOverviewOutput, ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  type KanbanItem,
  mapLeadItems,
  type StatusOverviewCreateTarget,
  type StatusOverviewItem,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

export function buildPriorPlanSeed({
  output,
  currentSection,
  model,
  item,
  locale = "en",
}: {
  readonly output: LeadStatusOverviewOutput | undefined;
  readonly currentSection: ReportSectionReadModel;
  readonly model: StatusOverviewModel;
  readonly item: StatusOverviewItem;
  readonly locale?: AppLocale | undefined;
}): { target: StatusOverviewCreateTarget; seed: KanbanItem } | null {
  if (
    output?.predecessor.availability !== "available" ||
    item.source !== "previous" ||
    !item.recordId ||
    !item.stableId
  )
    return null;
  const recordId = item.recordId;
  const stableId = item.stableId;
  if (currentSection.items.some((candidate) => candidate.stableId === stableId)) return null;
  const unit = model.units.find(
    (candidate) =>
      !candidate.historical &&
      candidate.columns.priorCommitments.items.some(
        (candidateItem) => candidateItem.key === item.key,
      ),
  );
  const predecessor = output.predecessor.section.items.find(
    (candidate) => candidate.id === recordId && candidate.stableId === stableId,
  );
  const mapped = predecessor
    ? mapLeadItems(output.predecessor.section, predecessor.type, locale).find(
        (candidate) => candidate.id === predecessor.id,
      )
    : undefined;
  if (!unit || !mapped) return null;
  const target: StatusOverviewCreateTarget = {
    source: "current",
    unitKind: unit.kind,
    unitId: unit.id,
  };
  const seed: KanbanItem =
    unit.kind === "activity"
      ? {
          ...mapped,
          stableId,
          text: item.text,
          nextStepText: null,
          parent: { kind: "activity", id: unit.id },
          productId: null,
          productName: unit.name,
          activityId: unit.id,
          activityName: unit.name,
          stageNames: [],
        }
      : {
          ...mapped,
          stableId,
          text: item.text,
          nextStepText: null,
          parent: { kind: "product", id: unit.id },
          productId: unit.id,
          productName: unit.name,
          activityId: null,
          activityName: undefined,
        };
  return { target, seed };
}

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

function projectedItems(editor: ReadyEditor, dialog: OverviewItemDialogState) {
  return dialog.week === "current"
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

function findAcknowledgedItem(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale,
): AcknowledgedOverviewItem | undefined {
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
  const identity = receipt.itemIdentities.find(
    (candidate) => candidate.clientId === submission.item.id,
  );
  if (!identity?.stableId) return undefined;
  const stableId = identity.stableId;
  const persisted = receipt.persistedItems.find(
    (row) => row.id === identity.serverId && row.stableId?.localeCompare(stableId) === 0,
  );
  if (persisted?.type !== dialog.week) return undefined;
  const confirmed = mapLeadItems(
    { ...editor.draft.section, items: receipt.persistedItems },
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
    const current = projectedItems(editor, dialog).find((row) => row.id === item.id);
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
  if (
    dialog.submission &&
    recovery?.phase === "reconciliation" &&
    recovery.token === dialog.submission.token
  )
    return t("overview.recoveryChangedWhileEditing");
  return null;
}

function discardedSaveRecovery(dialog: OverviewItemDialogState, locale: AppLocale): string | null {
  return dialog.submission?.discard?.failed
    ? createTranslatorFor(locale, "leadErrors")("overview.recoveryRestoreNotConfirmed")
    : null;
}

export function overviewEditorRecoveryReason(
  editor: ReadyEditor | null,
  dialog: OverviewItemDialogState | null,
  model: StatusOverviewModel,
  locale: AppLocale = "en",
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  if (!dialog) return null;
  if (!editor || editor.view.viewModel.isReadOnly) return t("overview.recoveryNotEditable");
  const scopeRecovery = submissionScopeRecovery(editor, dialog, locale);
  if (scopeRecovery) return scopeRecovery;
  if (dialog.submission?.discard) return discardedSaveRecovery(dialog, locale);
  const parent =
    dialog.mode === "create"
      ? { kind: dialog.target.unitKind, id: dialog.target.unitId }
      : (dialog.submission?.item.parent ?? dialog.item.parent);
  if (
    parent.kind === "unresolved" ||
    !model.units.some(
      (unit) => unit.kind === parent.kind && unit.id === parent.id && !unit.historical,
    )
  )
    return t("overview.recoveryUnitUnavailable");
  if (dialog.mode === "create")
    return dialog.submission && !overviewSubmittedItemIsCurrent(editor, dialog, locale)
      ? t("overview.recoverySubmittedNotConfirmed")
      : null;
  return editedItemRecoveryReason(editor, dialog, parent, locale);
}

function editedItemRecoveryReason(
  editor: ReadyEditor,
  dialog: Extract<OverviewItemDialogState, { mode: "edit" }>,
  parent: { readonly kind: "product" | "activity"; readonly id: string },
  locale: AppLocale,
): string | null {
  const t = createTranslatorFor(locale, "leadErrors");
  const item = findOverviewDraftItem(editor, dialog);
  const expectedWeek = dialog.submission ? dialog.week : dialog.target.source;
  if (item?.type !== expectedWeek) return t("overview.recoveryNotInSelectedWeek");
  const parentId = parent.kind === "product" ? item.projectId : item.activityId;
  if (parentId !== parent.id) return t("overview.recoveryMovedUnit");
  const currentItems =
    expectedWeek === "current"
      ? editor.view.viewModel.ownCurrentWeekItems
      : editor.view.viewModel.ownNextWeekItems;
  const current = currentItems.find((row) => row.id === item.id);
  const submittedReason = submittedEditRecoveryReason(dialog, current, locale);
  if (dialog.submission) return submittedReason;
  const baseline = dialog.promotion?.sourceItem ?? dialog.item;
  if (!current || !overviewItemFieldsUnchanged(baseline, current))
    return t("overview.recoveryChangedWhileEditing");
  return null;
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
    : createTranslatorFor(locale, "leadErrors")("overview.recoverySubmittedNotConfirmed");
}
