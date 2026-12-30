import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { type KanbanItem, type StatusOverviewModel } from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import {
  type AcknowledgedOverviewItem,
  acknowledgedOverviewItem,
  fieldsUnchanged,
  projectedItems,
  type ReadyEditor,
  receiptLiveRow,
} from "./overview-item-identity";

export { buildPriorPlanSeed } from "../overview-active-record/overview-contextual-records";
export type { AcknowledgedOverviewItem };

export function overviewSubmittedItemIsCurrent(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale = "en",
): boolean {
  const submitted = dialog.submission?.item;
  const stableId = dialog.mode === "edit" ? dialog.stableId : null;
  if (!submitted) return false;
  // A direct key matches only the row of the dialog's week, so a moved row stops confirming.
  const direct = editor.draft.section.items.find(
    (row) =>
      row.type === dialog.week && (stableId ? row.stableId === stableId : row.id === submitted.id),
  );
  if (direct) {
    const current = projectedItems(editor, dialog.week).find((row) => row.id === direct.id);
    return Boolean(current && fieldsUnchanged(submitted, current));
  }
  // A replaced id confirms only through a verified receipt whose live row stands in this week.
  return acknowledgedOverviewItem(editor, dialog, locale) !== undefined;
}

export function overviewAcknowledgedItem(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale = "en",
): AcknowledgedOverviewItem | undefined {
  return acknowledgedOverviewItem(editor, dialog, locale);
}

export function overviewItemFieldsUnchanged(before: KanbanItem, current: KanbanItem): boolean {
  return fieldsUnchanged(before, current);
}

export function findOverviewDraftItem(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
): ReportSectionReadModel["items"][number] | undefined {
  if (dialog.mode === "create") return undefined;
  const { stableId, target } = dialog;
  const rows = editor.draft.section.items;
  const week = dialog.submission ? dialog.week : target.source;
  if (stableId) {
    // The expected week is searched first; only a plain edit with no row there
    // takes the stableId from any week, so a moved row still reaches the reason logic.
    const inWeek = rows.find((row) => row.type === week && row.stableId === stableId);
    if (target.focusNextStep) return inWeek;
    return inWeek ?? rows.find((row) => row.stableId === stableId);
  }
  return findPhysicalDraftRow(editor, dialog, week);
}

// Without a stableId the physical recordId matches directly, week-cut only for focusNextStep.
function findPhysicalDraftRow(
  editor: ReadyEditor,
  dialog: Extract<OverviewItemDialogState, { mode: "edit" }>,
  week: "current" | "next",
): ReportSectionReadModel["items"][number] | undefined {
  const { target } = dialog;
  const physical = editor.draft.section.items.find(
    (row) => row.id === target.recordId && (!target.focusNextStep || row.type === week),
  );
  return physical ?? receiptLiveRow(editor, dialog)?.row;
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
