"use client";

import { type JSX, type KeyboardEvent, type RefObject, useImperativeHandle } from "react";

import { matchesShortcut } from "../../../../shared/lib/keyboard/shortcut-registry";
import type { ItemInput, ItemTarget } from "../../model/contextual-entry-contract";
import {
  persistableItemStatusToWorkflow,
  workflowToItemStatus,
} from "../../model/item-status/item-status";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import type { KanbanItem, Product } from "../../model/status-overview-next-step/types";
import type { ItemEditDraftStore } from "../item-edit-dialog/item-edit-draft-store";
import { OverviewEntryLine } from "../item-inline-editor/overview-entry-line";
import { useItemEditDialog } from "../status-overview/use-item-edit-dialog";
import { StatusOverviewInlineItemForm } from "./status-overview-inline-item-form";

export interface StatusOverviewInlineItemEditorProps {
  readonly retryItem?: KanbanItem | undefined;
  readonly onDetails?: ((origin: HTMLElement) => void) | undefined;
  readonly inert?: boolean | undefined;
  readonly target: ItemTarget;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
  readonly stagesForProduct: (productId: string) => readonly string[];
  readonly draftStore: ItemEditDraftStore;
  readonly currentUserName: string;
  readonly isPending?: boolean | undefined;
  readonly message?: string | null | undefined;
  readonly requestCloseRef?: RefObject<(() => void) | null> | undefined;
  readonly onSave: (item: KanbanItem) => void;
  readonly onSaveAndAddAnother: (item: KanbanItem) => void;
  readonly onCancel: () => void;
}

type EntryForm = Omit<
  ReturnType<typeof useItemEditDialog>,
  "dialogSurfaceRef" | "discardDialog" | "unloadGuardDialog"
>;

function fieldErrors(form: EntryForm) {
  const errors: Record<string, string> = {};
  if (form.textError) errors.text = form.textError;
  if (form.nextStepTextError) errors.nextStepText = form.nextStepTextError;
  if (form.parentError) errors.parent = form.parentError;
  if (form.stageError) errors.stageNames = form.stageError;
  if (form.pausedReasonError) errors.pausedReason = form.pausedReasonError;
  return errors;
}

function itemValue(form: EntryForm): ItemInput {
  return {
    text: form.text,
    nextStepText: form.nextStepText,
    stageNames: form.stageNames,
    status: persistableItemStatusToWorkflow(form.status),
    pausedReason: form.pausedReason,
  };
}

function entryView(form: EntryForm, props: StatusOverviewInlineItemEditorProps) {
  return {
    eligibleStages: form.availableStages,
    authorName: props.currentUserName,
    errors: fieldErrors(form),
    message: props.message ?? null,
    pending: props.isPending ?? false,
    dirty: props.draftStore.isDirty(),
    canSubmit: true,
  };
}

function applyEntryChange(next: ItemInput, form: EntryForm, draftStore: ItemEditDraftStore): void {
  const value = itemValue(form);
  // Toast Undo calls back after the render that cleared the entry.
  if (next.text !== draftStore.getSnapshot().text) form.onTextChange(next.text);
  if (next.nextStepText !== value.nextStepText) form.onNextStepTextChange(next.nextStepText);
  if (next.status !== value.status) form.onStatusSelect(workflowToItemStatus(next.status));
  if (next.pausedReason !== value.pausedReason) form.onPausedReasonChange(next.pausedReason);
  if (next.stageNames !== value.stageNames) form.onStageChange([...next.stageNames]);
}

function shortcutSave(event: KeyboardEvent, form: EntryForm) {
  if (matchesShortcut(event, "saveAndAdd")) return { run: form.handleSaveAndAddAnother };
  return matchesShortcut(event, "saveRecord") ? { run: form.handleSave } : null;
}

function handleEntryKey(
  event: KeyboardEvent<HTMLDivElement>,
  form: EntryForm,
  isPending: boolean | undefined,
): void {
  if (!event.currentTarget.contains(event.target as Node)) return;
  if (event.key === "Escape") {
    event.stopPropagation();
    form.requestClose();
  }
  // The nested form already saved when its own saveAndAdd handler prevented the default.
  if (event.defaultPrevented) return;
  const save = shortcutSave(event, form);
  if (!save) return;
  event.preventDefault();
  if (!isPending) save.run?.();
}

function EntryPresentation({
  props,
  form,
}: {
  readonly props: StatusOverviewInlineItemEditorProps;
  readonly form: EntryForm;
}) {
  const Presentation = props.onDetails ? OverviewEntryLine : StatusOverviewInlineItemForm;
  return (
    <Presentation
      requiresStages={form.requiresStages}
      onDetails={props.onDetails ?? (() => undefined)}
      target={props.target}
      value={itemValue(form)}
      view={entryView(form, props)}
      onChange={(next) => {
        applyEntryChange(next, form, props.draftStore);
      }}
      onSubmit={(mode) => {
        if (props.isPending) return;
        if (mode === "save") form.handleSave();
        else form.handleSaveAndAddAnother?.();
      }}
      onCancel={form.requestClose}
    />
  );
}

// The optimistic row is already in the week. Retrying the original request
// must not offer to add that row a second time or include later typing.
function entryCommands(props: StatusOverviewInlineItemEditorProps, draft: EntryForm): EntryForm {
  const previous = props.retryItem;
  if (!previous) return draft;
  const retry = () => {
    props.onSave(previous);
  };
  return { ...draft, handleSave: retry, handleSaveAndAddAnother: retry };
}

export function StatusOverviewInlineItemEditor(
  props: StatusOverviewInlineItemEditorProps,
): JSX.Element {
  const { dialogSurfaceRef, discardDialog, unloadGuardDialog, ...draft } = useEntryForm(props);
  const form = entryCommands(props, draft);
  useImperativeHandle(props.requestCloseRef, () => form.requestClose, [form.requestClose]);
  return (
    <div
      role="presentation"
      ref={dialogSurfaceRef}
      inert={props.inert}
      onKeyDown={(event) => {
        handleEntryKey(event, form, props.isPending);
      }}
    >
      <EntryPresentation props={props} form={form} />
      {discardDialog}
      {unloadGuardDialog}
    </div>
  );
}

function useEntryForm(props: StatusOverviewInlineItemEditorProps) {
  const { target } = props;
  return useItemEditDialog({
    item: null,
    presentation: "inline",
    contextualCreateValidation: true,
    draftStore: props.draftStore,
    products: props.products.filter(
      (p) => target.parent.kind === "product" && p.id === target.parent.id,
    ),
    activities: props.activities.filter(
      (a) => target.parent.kind === "activity" && a.id === target.parent.id,
    ),
    week: target.week,
    currentUserName: props.currentUserName,
    stagesForProduct: props.stagesForProduct,
    onSave: props.onSave,
    onSaveAndAddAnother: props.onSaveAndAddAnother,
    onCancel: props.onCancel,
    isPending: props.isPending,
  });
}
