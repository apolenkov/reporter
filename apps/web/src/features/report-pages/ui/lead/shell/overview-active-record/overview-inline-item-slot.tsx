import type { JSX, RefObject } from "react";

import {
  type KanbanItem,
  ownedStagesForProject,
  type StatusOverviewEditorSlot,
  StatusOverviewInlineItemEditor,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import {
  OverviewEditorDialog,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

interface ItemActions {
  readonly showDetails: (origin: HTMLElement) => void;
  readonly dialog: OverviewItemDialogState | null;
  readonly recoveryReason: string | null;
  readonly error: string | null;
  readonly requestCloseRef: RefObject<(() => void) | null>;
  readonly save: (item: KanbanItem) => void;
  readonly saveAndAddAnother: ((item: KanbanItem) => void) | undefined;
  readonly close: () => void;
}

type CreateDialog = Extract<OverviewItemDialogState, { mode: "create" }>;

// The open contextual composer that may render inside its unit.
function inlineComposer(editor: ReadyEditor | null, actions: ItemActions) {
  const dialog = actions.dialog;
  if (
    !editor ||
    dialog?.mode !== "create" ||
    !dialog.contextual ||
    (dialog.detailsOpen === true && !dialog.detailsBaseline) ||
    actions.recoveryReason ||
    editor.generation !== dialog.generation ||
    editor.view.viewModel.isReadOnly
  )
    return undefined;
  return { editor, dialog };
}

interface InlineEditorInput {
  readonly editor: ReadyEditor;
  readonly dialog: CreateDialog;
  readonly unit: StatusOverviewModel["units"][number];
  readonly actions: ItemActions;
  readonly onSaveAndAddAnother: (item: KanbanItem) => void;
}

function inlineEditorData(editor: ReadyEditor) {
  const view = editor.view.viewModel;
  return {
    products: view.products,
    activities: view.activityOptions,
    stagesForProduct: (id: string) => ownedStagesForProject(editor.draft.section, id),
    currentUserName: view.currentUser.name,
  };
}

function inlineItemEditor(input: InlineEditorInput) {
  const { editor, dialog, unit, actions } = input;
  return (
    <StatusOverviewInlineItemEditor
      key={`${unit.key}:${dialog.week}:${dialog.seq}`}
      target={{
        kind: "item",
        parent: { kind: unit.kind, id: unit.id, name: unit.name },
        week: dialog.week,
      }}
      retryItem={dialog.submission?.item}
      onDetails={actions.showDetails}
      inert={dialog.detailsOpen}
      {...inlineEditorData(editor)}
      draftStore={dialog.draftStore}
      isPending={dialog.submission !== null && editor.draft.autosave.state !== "error"}
      message={actions.error}
      requestCloseRef={dialog.detailsOpen ? undefined : actions.requestCloseRef}
      onSave={actions.save}
      onSaveAndAddAnother={input.onSaveAndAddAnother}
      onCancel={actions.close}
    />
  );
}

export function overviewInlineItemSlot(
  editor: ReadyEditor | null,
  model: StatusOverviewModel,
  actions: ItemActions,
): StatusOverviewEditorSlot | undefined {
  const composer = inlineComposer(editor, actions);
  if (!composer) return undefined;
  const { dialog } = composer;
  const unit = model.units.find(
    (candidate) =>
      candidate.kind === dialog.target.unitKind &&
      candidate.id === dialog.target.unitId &&
      !candidate.historical,
  );
  const onSaveAndAddAnother = actions.saveAndAddAnother;
  if (!unit || !onSaveAndAddAnother) return undefined;
  return {
    mode: "create",
    unitKey: unit.key,
    source: dialog.week,
    recordId: null,
    content: inlineItemEditor({ ...composer, unit, actions, onSaveAndAddAnother }),
  };
}

// The unit the edited item belongs to; a pending submission knows it first.
function editorParent(editing: OverviewItemDialogState) {
  return editing.mode === "create"
    ? { kind: editing.target.unitKind, id: editing.target.unitId }
    : (editing.submission?.item.parent ?? editing.item.parent);
}

function isAutosaveBusy({ draft }: ReadyEditor): boolean {
  return (
    draft.autosave.state !== "error" &&
    (draft.autosave.dirty ||
      draft.autosave.isInFlight ||
      draft.autosave.state === "pending" ||
      draft.autosave.state === "saving")
  );
}

function isSaveDisabled(editor: ReadyEditor, editing: OverviewItemDialogState): boolean {
  return (
    editing.submission?.discard != null ||
    (editing.mode === "edit" && editing.promotion?.pending === true) ||
    (editing.submission !== null && isAutosaveBusy(editor))
  );
}

interface OverviewEditorActions {
  onSave: (item: KanbanItem) => void;
  onSaveAndAddAnother?: ((item: KanbanItem) => void) | undefined;
  onCancel: () => void;
  onWeekChange: (week: "current" | "next") => void;
  requestCloseRef: RefObject<(() => void) | null>;
}

function buildOverviewEditor(
  editor: ReadyEditor | null,
  editing: OverviewItemDialogState | null,
  { onSave, onSaveAndAddAnother, onCancel, onWeekChange, requestCloseRef }: OverviewEditorActions,
): JSX.Element | undefined {
  if (!editor || !editing || editor.view.viewModel.isReadOnly) return undefined;
  if (editing.generation !== editor.generation) return undefined;
  if (editorParent(editing).kind === "unresolved") return undefined;
  return (
    <OverviewEditorDialog
      editor={editor}
      dialog={editing}
      isReadOnly={false}
      saveDisabled={isSaveDisabled(editor, editing)}
      onSave={onSave}
      onSaveAndAddAnother={onSaveAndAddAnother}
      onCancel={onCancel}
      onWeekChange={editing.mode === "create" ? undefined : onWeekChange}
      requestCloseRef={requestCloseRef}
    />
  );
}

export function overviewEditor(
  editor: ReadyEditor | null,
  dialog: ItemActions & {
    readonly changeWeek: (week: "current" | "next") => void;
    readonly dismissDetails: () => void;
  },
  /** Closes a record's window and offers its discarded text back. */
  discard?: () => void,
): JSX.Element | undefined {
  return buildOverviewEditor(editor, dialog.recoveryReason ? null : dialog.dialog, {
    onSave: dialog.save,
    onSaveAndAddAnother: dialog.saveAndAddAnother,
    onCancel: discard ?? (dialog.dialog?.detailsOpen ? dialog.dismissDetails : dialog.close),
    onWeekChange: dialog.changeWeek,
    requestCloseRef: dialog.requestCloseRef,
  });
}
