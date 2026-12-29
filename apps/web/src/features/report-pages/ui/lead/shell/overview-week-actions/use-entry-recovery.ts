import { useContext, useEffectEvent, useLayoutEffect, useMemo } from "react";

import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { isLeaveApproved } from "../../../../../../shared/lib/leave-guard/leave-guard";
import {
  persistableItemStatusToWorkflow,
  type StatusOverviewCreateTarget as Target,
  type StatusOverviewUnit,
  weekEntryTextsKey,
  type WeeklyNotes,
  workflowToItemStatus,
} from "../../../../../report-sections";
import {
  createOverviewComposerState,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import {
  type EntryMemory,
  useRetainedOverviewState,
} from "../overview-input-provider/overview-input-provider";
import {
  createEditOverviewRecordState,
  createOverviewRecordState,
  isRecordInputEdited,
  type OverviewRecordState,
  type SetOverviewRecord,
} from "../overview-record-state/overview-record-state";
import type {
  OverviewControllerResult as Controller,
  ReadyEditor,
} from "../use-open-work-register/use-overview-controller";
import {
  clearEntryDraft,
  type EntryDraft,
  type EntryScope,
  readEntryDraft,
  saveEntryDraft,
} from "./entry-reload";

type Row = Exclude<EntryDraft, { kind: "note" | "buffer" }>;
type Item = Extract<EntryDraft, { kind: "item" }>;

export function entryKey(reportId: string, target: Target): string {
  return `${reportId}:entry:${weekEntryTextsKey(target.unitKind, target.unitId, target.source)}`;
}

export function hasField(controller: Controller, unit: StatusOverviewUnit): boolean {
  return (
    controller.canEdit &&
    !unit.historical &&
    (unit.kind !== "product" ||
      unit.unstaged === true ||
      Boolean(controller.ownedStageStartsForProduct?.(unit.id).length))
  );
}

function rememberBuffers(memory: EntryMemory, scope: EntryScope) {
  memory.snapshot().forEach((draft, key) => {
    if (draft.mode !== "create" || key !== entryKey(scope.reportId, draft.target)) return;
    const slot = { ...scope, buffer: draft.target };
    if (isLeaveApproved()) {
      clearEntryDraft(slot);
      return;
    }
    saveEntryDraft(slot, {
      kind: "buffer",
      text: draft.draftStore.getSnapshot().text,
      batch: draft.batch && [...draft.batch],
      previousBatch: draft.previousBatch && [...draft.previousBatch],
    });
  });
}

function pasteCommitted(editor: ReadyEditor, batch?: readonly string[]) {
  if (!batch?.length) return false;
  const ids = new Set(editor.draft.section.items.map((item) => item.stableId));
  return batch.every((id) => ids.has(id));
}

function openEntryKey(controller: Controller) {
  const dialog = controller.dialog.dialog;
  return dialog?.mode === "create" ? entryKey(controller.guided.reportId, dialog.target) : null;
}

function restoreBuffer(
  controller: Controller,
  memory: EntryMemory,
  slot: EntryScope & { buffer: Target },
) {
  const editor = controller.readyEditor;
  if (!editor) return;
  const target = slot.buffer;
  const saved = readEntryDraft(slot);
  if (saved?.kind !== "buffer") return;
  const key = entryKey(slot.reportId, target);
  clearEntryDraft(slot);
  if (memory.read(key)) return;
  if (openEntryKey(controller) === key) return;
  // A lost response may already have committed the entire paste.
  if (pasteCommitted(editor, saved.batch)) return;
  const composer = createOverviewComposerState(editor, target, null);
  composer.draftStore.setters.setText(saved.text);
  memory.write(key, {
    ...composer,
    mode: "create",
    contextual: true,
    target,
    batch: saved.batch,
    previousBatch: saved.previousBatch ?? [],
  });
}

function useBufferRecovery(controller: Controller, memory: EntryMemory, scope?: EntryScope) {
  const units = controller.model.units.filter((unit) => hasField(controller, unit));
  // Only probe storage when the set of editable fields changes, never per keystroke.
  const fields = units.map((unit) => `${unit.kind}:${unit.id}`).join(",");
  const restore = useEffectEvent((owner: EntryScope) => {
    for (const unit of units) {
      const target = { unitKind: unit.kind, unitId: unit.id };
      restoreBuffer(controller, memory, { ...owner, buffer: { ...target, source: "current" } });
      restoreBuffer(controller, memory, { ...owner, buffer: { ...target, source: "next" } });
    }
  });
  useLayoutEffect(() => {
    if (scope && fields) restore(scope);
  }, [scope, fields]);
}

function itemDraft(dialog: OverviewItemDialogState): Item | null {
  const store = dialog.draftStore;
  const { parent, status, ...fields } = store.getSnapshot();
  if (!store.isDirty() || parent.kind === "unresolved") return null;
  if (dialog.mode === "edit" && !dialog.stableId) return null;
  return {
    ...fields,
    kind: "item",
    week: dialog.week,
    stableId: dialog.stableId,
    status: persistableItemStatusToWorkflow(status),
    statusChosen: store.isStatusChosen(),
    unitKind: parent.kind,
    unitId: parent.id,
    details: dialog.detailsOpen,
  };
}

function recordDraft(record: OverviewRecordState): EntryDraft | null {
  if (!isRecordInputEdited(record)) return null;
  const target = {
    unitKind: record.parent.kind,
    unitId: record.parent.id,
    stableId: record.baseline ? record.identity.stableId : null,
  };
  return record.kind === "risk"
    ? { ...target, kind: "risk", ...record.value }
    : { ...target, kind: "decision", ...record.value };
}

function itemState(editor: ReadyEditor, saved: Item): OverviewItemDialogState | null {
  const { week: source, stableId } = saved;
  if (stableId === null) {
    const target = { source, unitId: saved.unitId, unitKind: saved.unitKind };
    return {
      ...createOverviewComposerState(editor, target, null),
      mode: "create",
      contextual: true,
      target,
    };
  }
  const view = editor.view.viewModel;
  const rows = source === "current" ? view.ownCurrentWeekItems : view.ownNextWeekItems;
  const item = rows.find((row) => row.stableId === stableId);
  if (!item || view.publishedLockedItemIds.has(item.id)) return null;
  const target = { source, recordId: item.id };
  return {
    ...createOverviewComposerState(editor, target, item),
    mode: "edit",
    item,
    target,
    surface: "record",
  };
}

function restoreItem(editor: ReadyEditor, saved: Item) {
  const dialog = itemState(editor, saved);
  if (!dialog) return null;
  dialog.draftStore.restoreSnapshot(
    {
      text: saved.text,
      nextStepText: saved.nextStepText,
      pausedReason: saved.pausedReason,
      status: workflowToItemStatus(saved.status),
      parent: { kind: saved.unitKind, id: saved.unitId },
      priorityRank: saved.priorityRank ?? null,
      stageNames: [...saved.stageNames],
    },
    saved.statusChosen ?? false,
  );
  return { ...dialog, detailsOpen: saved.details ?? dialog.mode === "edit" };
}

function openRecord(
  editor: ReadyEditor,
  model: Controller["model"],
  saved: Pick<Exclude<Row, Item>, "kind" | "stableId" | "unitId" | "unitKind">,
) {
  const { kind, stableId, unitKind, unitId } = saved;
  return stableId === null
    ? createOverviewRecordState(editor, model, { kind, unitKind, unitId })
    : createEditOverviewRecordState(editor, model, { kind, stableId });
}

function restoreRecord(editor: ReadyEditor, model: Controller["model"], saved: Exclude<Row, Item>) {
  const { kind, stableId, unitKind, unitId, ...value } = saved;
  const record = openRecord(editor, model, { kind, stableId, unitId, unitKind });
  if (record?.parent.id !== unitId || record.parent.kind !== unitKind) return null;
  if ("severity" in value) return record.kind === "risk" ? { ...record, value } : null;
  return record.kind === "decision" ? { ...record, value } : null;
}

function resume(controller: Controller, scope: EntryScope, setRecord: SetOverviewRecord) {
  const saved = readEntryDraft(scope);
  if (!saved || saved.kind === "note" || saved.kind === "buffer") return;
  const valid = controller.model.units.some(
    (u) => !u.historical && u.kind === saved.unitKind && u.id === saved.unitId,
  );
  if (valid && offerEntry(controller, saved, setRecord)) clearEntryDraft(scope);
}

function offerEntry(controller: Controller, saved: Row, setRecord: SetOverviewRecord) {
  if (!controller.readyEditor) return false;
  if (saved.kind === "item") {
    const dialog = restoreItem(controller.readyEditor, saved);
    if (!dialog) return false;
    controller.dialog.restoreDialog(dialog);
    return true;
  }
  const record = restoreRecord(controller.readyEditor, controller.model, saved);
  if (!record) return false;
  setRecord((previous) => previous ?? record);
  return true;
}

function isSubmitting(controller: Controller) {
  if (controller.readyEditor?.draft.autosave.state === "error") return false;
  const submission = controller.record.state?.submission;
  if (submission?.phase === "not-sent" || submission?.phase === "unresolved") return false;
  return Boolean(controller.dialog.dialog?.submission ?? submission);
}

function remember(controller: Controller, scope: EntryScope) {
  const dialog = controller.dialog.dialog;
  const record = controller.record.state;
  if (isLeaveApproved() || isSubmitting(controller)) {
    clearEntryDraft(scope);
    return;
  }
  // An unavailable target may become editable again before the draft expires.
  const entry = dialog ? itemDraft(dialog) : record && recordDraft(record);
  if (entry) saveEntryDraft(scope, entry);
}

function weeklyNotes(scope: EntryScope) {
  return {
    read(noteId: string) {
      const draft = readEntryDraft({ ...scope, noteId });
      return draft?.kind === "note" ? draft : null;
    },
    save(noteId: string, title: string, description: string) {
      if (isLeaveApproved()) return;
      saveEntryDraft({ ...scope, noteId }, { kind: "note", title, description });
    },
    clear(noteId: string) {
      clearEntryDraft({ ...scope, noteId });
    },
  };
}

function useEntryScope(controller: Controller) {
  const userId = useContext(SessionContext)?.user?.id;
  const reportId = controller.guided.reportId;
  const section = controller.readyEditor?.draft.section;
  const sectionId = section?.authorId === userId ? section?.reportSectionId : undefined;
  return useMemo(
    () => (userId && sectionId ? { userId, reportId, sectionId } : undefined),
    [userId, reportId, sectionId],
  );
}

export function useEntryRecovery(
  controller: Controller,
  memory: EntryMemory,
): WeeklyNotes | undefined {
  const scope = useEntryScope(controller);
  useBufferRecovery(controller, memory, scope);
  const { canEdit } = controller;
  const [, setRecord] = useRetainedOverviewState("record", controller.guided.reportId);
  const onHide = useEffectEvent(() => {
    if (!scope) return;
    rememberBuffers(memory, scope);
    remember(controller, scope);
  });
  useLayoutEffect(() => {
    if (!scope || !canEdit) return;
    const hide = () => {
      onHide();
    };
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
    };
  }, [scope, canEdit]);
  useLayoutEffect(() => {
    if (!scope || !canEdit) return;
    const occupied = controller.dialog.dialog ?? controller.record.state ?? controller.plan.dialog;
    if (!occupied && controller.canStartAction) resume(controller, scope, setRecord);
  }, [controller, canEdit, scope, setRecord]);
  return useMemo(() => (canEdit && scope ? weeklyNotes(scope) : undefined), [canEdit, scope]);
}
