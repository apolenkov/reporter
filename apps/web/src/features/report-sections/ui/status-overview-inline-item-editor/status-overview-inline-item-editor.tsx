"use client";

import { type JSX, type RefObject, useLayoutEffect } from "react";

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

function useCloseRef(ref: RefObject<(() => void) | null> | undefined, close: () => void) {
  useLayoutEffect(() => {
    if (!ref) return;
    ref.current = close;
    return () => {
      ref.current = null;
    };
  }, [ref, close]);
}

function fieldErrors(
  form: Omit<
    ReturnType<typeof useItemEditDialog>,
    "dialogSurfaceRef" | "discardDialog" | "unloadGuardDialog"
  >,
) {
  const errors: Record<string, string> = {};
  if (form.textError) errors.text = form.textError;
  if (form.nextStepTextError) errors.nextStepText = form.nextStepTextError;
  if (form.parentError) errors.parent = form.parentError;
  if (form.stageError) errors.stageNames = form.stageError;
  if (form.pausedReasonError) errors.pausedReason = form.pausedReasonError;
  return errors;
}

function itemValue(
  form: Omit<
    ReturnType<typeof useItemEditDialog>,
    "dialogSurfaceRef" | "discardDialog" | "unloadGuardDialog"
  >,
): ItemInput {
  return {
    text: form.text,
    nextStepText: form.nextStepText,
    stageNames: form.stageNames,
    status: persistableItemStatusToWorkflow(form.status),
    pausedReason: form.pausedReason,
  };
}

export function StatusOverviewInlineItemEditor(
  props: StatusOverviewInlineItemEditorProps,
): JSX.Element {
  const { target } = props;
  const { dialogSurfaceRef, discardDialog, unloadGuardDialog, ...form } = useEntryForm(props);
  useCloseRef(props.requestCloseRef, form.requestClose);
  const value = itemValue(form);
  const errors = fieldErrors(form);
  const Presentation = props.onDetails ? OverviewEntryLine : StatusOverviewInlineItemForm;
  return (
    <div
      role="presentation"
      ref={dialogSurfaceRef}
      inert={props.inert}
      onKeyDown={(event) => {
        if (!event.currentTarget.contains(event.target as Node)) return;
        if (event.key === "Escape") {
          event.stopPropagation();
          form.requestClose();
        }
        if (matchesShortcut(event, "saveAndAdd")) {
          event.preventDefault();
          if (!props.isPending) form.handleSaveAndAddAnother?.();
          return;
        }
        if (matchesShortcut(event, "saveRecord")) {
          event.preventDefault();
          if (!props.isPending) form.handleSave();
        }
      }}
    >
      <Presentation
        onDetails={props.onDetails ?? (() => undefined)}
        target={target}
        value={value}
        view={{
          eligibleStages: form.availableStages,
          authorName: props.currentUserName,
          errors,
          message: props.message ?? null,
          pending: props.isPending ?? false,
          dirty: props.draftStore.isDirty(),
          canSubmit: true,
        }}
        onChange={(next) => {
          // Toast Undo calls back after the render that cleared the entry.
          if (next.text !== props.draftStore.getSnapshot().text) form.onTextChange(next.text);
          if (next.nextStepText !== value.nextStepText)
            form.onNextStepTextChange(next.nextStepText);
          if (next.status !== value.status) form.onStatusSelect(workflowToItemStatus(next.status));
          if (next.pausedReason !== value.pausedReason)
            form.onPausedReasonChange(next.pausedReason);
          if (next.stageNames !== value.stageNames) form.onStageChange([...next.stageNames]);
        }}
        onSubmit={(mode) => {
          if (props.isPending) return;
          if (mode === "save") form.handleSave();
          else form.handleSaveAndAddAnother?.();
        }}
        onCancel={form.requestClose}
      />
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
