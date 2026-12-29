import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type { DraftPatch } from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import {
  findOverviewDraftItem,
  overviewSubmittedItemIsCurrent,
} from "../overview-editor-recovery/overview-editor-recovery";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import type { OverviewUndoWrite } from "../use-overview-record-editor/use-overview-undo";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

// Snapshot of the row a first Save is about to overwrite. Later attempts keep
// the first snapshot: the draft already holds the failed attempt by then.
export function restorePatchFor(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
): DraftPatch | null {
  if (dialog.submission) return dialog.submission.restore;
  const row = findOverviewDraftItem(editor, dialog);
  if (!row?.id) return null;
  const patch =
    dialog.mode === "edit" && dialog.target.focusNextStep && !dialog.promotion
      ? { nextStepText: row.nextStepText ?? null }
      : row;
  return { kind: "item-patch", itemId: row.id, patch };
}

// Patch that undoes a Save the lead abandons after it failed. Only the failed
// state qualifies: a save in flight may still land, and a draft edited since
// the submission is no longer this update's to revert.
export function abandonedSaveRestorePatch(
  editor: ReadyEditor,
  dialog: OverviewItemDialogState,
  locale: AppLocale = "en",
): DraftPatch | null {
  const submission = dialog.submission;
  if (
    !submission ||
    editor.draft.autosave.state !== "error" ||
    dialog.generation !== editor.generation ||
    !overviewSubmittedItemIsCurrent(editor, dialog, locale)
  )
    return null;
  if (dialog.mode === "edit") return submission.restore;
  const week = dialog.week;
  const rows =
    week === "current"
      ? editor.view.viewModel.ownCurrentWeekItems
      : editor.view.viewModel.ownNextWeekItems;
  return {
    kind: "week-items",
    week,
    items: rows.filter((row) => row.id !== submission.item.id),
  };
}

function ownUnitRecord(editor: ReadyEditor, kind: "risk" | "decision", stableId: string) {
  const view = editor.view.viewModel;
  const entry =
    kind === "risk"
      ? view.ownRisks.find((row) => row.stableId === stableId)
      : view.ownDecisions.find((row) => row.stableId === stableId);
  if (!entry || entry.foreign) return null;
  return "severity" in entry
    ? { kind: "risk" as const, entry }
    : { kind: "decision" as const, entry };
}

// Deleting a unit record stays reversible by creating the same record again.
export function unitRecordDeletion(
  editor: ReadyEditor,
  { kind, stableId }: { readonly kind: "risk" | "decision"; readonly stableId: string },
  locale: AppLocale,
): OverviewUndoWrite | null {
  const reportSectionId = editor.draft.section.reportSectionId;
  const record = ownUnitRecord(editor, kind, stableId);
  if (!record) return null;
  const patch: DraftPatch = {
    kind: "discard-created-record",
    reportSectionId,
    record,
  };
  return {
    section: editor.draft.section,
    target: { kind, stableId },
    patch,
    deletion: true,
    message: createTranslatorFor(
      locale,
      "leadErrors",
    )(kind === "risk" ? "overview.riskDeleted" : "overview.decisionDeleted"),
    reverse: () => ({ kind: "create-record", reportSectionId, record }),
  };
}
