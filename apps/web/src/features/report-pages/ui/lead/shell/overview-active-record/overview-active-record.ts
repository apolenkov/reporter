import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import {
  type ActiveRecordEditor,
  isUnstagedProject,
  type KanbanItem,
  type StatusOverviewItem,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { findOverviewDraftItem } from "../overview-editor-recovery/overview-editor-recovery";
import {
  announceAlreadyPlanned,
  itemChange,
} from "../overview-record-state/overview-reversible-changes";
import { workSignature } from "../overview-record-state/overview-undo";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import type { OverviewUndoWrite, UndoOffer } from "../use-overview-record-editor/use-overview-undo";

interface PanelActions {
  dialog: OverviewItemDialogState | null;
  recoveryReason: string | null;
  error: string | null;
  close: () => void;
  leave: () => void;
  restoreDialog: (saved: OverviewItemDialogState) => void;
  showDetails: (origin: HTMLElement) => void;
  save: (value: KanbanItem) => void;
}
type EditDialog = Extract<OverviewItemDialogState, { mode: "edit" }>;
type Occurrence = StatusOverviewItem;

interface UndoActions {
  readonly write: (change: OverviewUndoWrite) => Promise<boolean>;
  readonly announce: (offer: UndoOffer) => void;
}

interface RecordPanelInput {
  readonly editor: ReadyEditor | null;
  readonly actions: PanelActions;
  readonly model: StatusOverviewModel;
  readonly undo: UndoActions;
  readonly locale?: AppLocale | undefined;
}

interface RecordContext {
  readonly editor: ReadyEditor;
  readonly actions: PanelActions;
  readonly dialog: EditDialog;
  readonly occurrence: Occurrence;
  readonly published: boolean;
  readonly undo: UndoActions;
  readonly locale: AppLocale;
}

function recordStatus({ editor, actions, dialog, locale }: RecordContext) {
  const t = createTranslatorFor(locale, "leadErrors");
  const failed = !!dialog.submission && editor.draft.autosave.state === "error";
  return {
    failed,
    pending: dialog.submission !== null && !actions.error,
    error: failed && !dialog.detailsOpen ? t("overview.notSavedConnection") : actions.error,
  };
}

function saveRecordDraft({ actions, dialog }: RecordContext) {
  const fields = dialog.draftStore.getSnapshot();
  actions.save({
    ...dialog.item,
    text: fields.text.trim(),
    stageNames: fields.stageNames,
    nextStepText: fields.nextStepText.trim() || null,
  });
}

function removeRecord(context: RecordContext, onlyStep: boolean | undefined) {
  const { editor, actions, dialog, occurrence, published, undo, locale } = context;
  if (dialog.submission) return;
  if (!onlyStep && published) return;
  const change = itemChange(editor, occurrence, { action: onlyStep ? "step" : "delete", locale });
  if (change) {
    actions.close();
    void undo.write(change);
  }
}

function moveRecord({ editor, actions, dialog, occurrence, undo, locale }: RecordContext) {
  if (dialog.draftStore.isDirty() || dialog.submission) return;
  const change = itemChange(editor, occurrence, { action: "move", locale });
  if (!change) return;
  actions.close();
  if (!announceAlreadyPlanned(editor, occurrence, locale)) void undo.write(change);
}

function isLockedOrPublished(
  editor: ReadyEditor,
  model: StatusOverviewModel,
  { occurrence, recordId }: { readonly occurrence: Occurrence; readonly recordId: string },
) {
  return (
    editor.view.viewModel.publishedLockedItemIds.has(recordId) || isPublished(model, occurrence)
  );
}

export function rowRemoval(
  { editor, model, undo, locale }: Omit<RecordPanelInput, "actions">,
  item: Occurrence,
): (() => void) | undefined {
  const { recordId, editTarget } = item;
  if (!editor || editor.view.isSubmitted || editor.view.viewModel.isReadOnly) return undefined;
  if (!editTarget || !recordId || !item.stableId || item.resolution) return undefined;
  const step = editTarget.focusNextStep === true;
  if (!step && isLockedOrPublished(editor, model, { occurrence: item, recordId })) return undefined;
  return () => {
    const change = itemChange(editor, item, { action: step ? "step" : "delete", locale });
    if (change) void undo.write(change);
  };
}

function recordActions(context: RecordContext) {
  const { editor, actions, dialog, undo, locale } = context;
  return {
    close: actions.close,
    discard: () => {
      discardRecordDraft({ editor, actions, dialog, announce: undo.announce, locale });
    },
    leave: actions.leave,
    details: actions.showDetails,
    save: () => {
      saveRecordDraft(context);
    },
    remove: (onlyStep?: boolean) => {
      removeRecord(context, onlyStep);
    },
    move: () => {
      moveRecord(context);
    },
  };
}

export function recordPanel(input: RecordPanelInput): ActiveRecordEditor | null {
  const { editor, actions, model, undo, locale = "en" } = input;
  const dialog = actions.dialog;
  if (!editor || dialog?.mode !== "edit" || dialog.surface !== "record" || actions.recoveryReason)
    return null;
  const source = dialog.target.focusNextStep === true ? "next" : dialog.target.source;
  // Autosave can replace the row ID while the lead is editing. Resolve it
  // just as saving and recovery do, keeping the original week and draft.
  const recordId = findOverviewDraftItem(editor, dialog)?.id ?? dialog.target.recordId;
  const occurrence = findOccurrence(model, source, recordId);
  if (!occurrence?.editTarget || !occurrence.recordId) return null;
  const published = isLockedOrPublished(editor, model, {
    occurrence,
    recordId: occurrence.recordId,
  });
  const context = { editor, actions, dialog, occurrence, published, undo, locale };
  return {
    ...recordStatus(context),
    id: occurrence.recordId,
    stableId: dialog.stableId,
    source,
    store: dialog.draftStore,
    isUnstaged: (id) => isUnstagedProject(editor.draft.section.projects, id),
    published,
    detailsOpen: dialog.detailsOpen === true,
    ...recordActions(context),
  };
}

function findOccurrence(model: StatusOverviewModel, source: "current" | "next", id: string) {
  return model.units
    .flatMap((unit) => unit.columns[source === "next" ? "nextWeek" : "currentWeek"].items)
    .find((item) => item.recordId === id);
}

function discardRecordDraft({
  editor,
  actions,
  dialog,
  announce,
  locale,
}: {
  readonly editor: ReadyEditor;
  readonly actions: PanelActions;
  readonly dialog: OverviewItemDialogState;
  readonly announce: (offer: UndoOffer) => void;
  readonly locale: AppLocale;
}) {
  actions.close();
  if (dialog.submission || !dialog.stableId || !dialog.draftStore.isDirty()) return;
  const target = { kind: "item" as const, stableId: dialog.stableId };
  announce({
    target,
    scope: editor.draft.receiptScope,
    signature: workSignature(editor.draft.section, target),
    input: true,
    message: createTranslatorFor(locale, "leadErrors")("overview.draftDiscarded"),
    reverse: () => ({
      kind: "restore-input",
      restore: () => {
        actions.restoreDialog(dialog);
      },
    }),
  });
}

function isPublished(
  model: StatusOverviewModel,
  occurrence: NonNullable<ReturnType<typeof findOccurrence>>,
) {
  return model.units.some((unit) =>
    [...unit.columns.lastWeek.items, ...unit.columns.priorCommitments.items].some(
      (row) => row.stableId && row.stableId === occurrence.stableId,
    ),
  );
}
