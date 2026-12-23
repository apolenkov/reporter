"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import type { KanbanItem } from "../status-overview-next-step/types";
import type { UnifiedActivityEntry } from "./unified-activity-entry";

export interface UnifiedActivityEditState {
  readonly entry: UnifiedActivityEntry;
  readonly seq: number;
}

function weekItems(
  entries: readonly UnifiedActivityEntry[],
  week: "current" | "next",
): KanbanItem[] {
  return entries.filter((entry) => entry.week === week).map((entry) => entry.item);
}

function replaceWeekItem(
  entries: readonly UnifiedActivityEntry[],
  week: "current" | "next",
  next: KanbanItem,
): KanbanItem[] {
  return weekItems(entries, week).map((item) => (item.id === next.id ? next : item));
}

// Every save remints physical item ids, so a captured entry can outlive its
// own id while the dialog is open. Re-resolve against the latest entries of
// the SAME week: exact id first, then exactly one own row sharing the captured
// stableId. Anything else — missing, moved, foreign, ambiguous, or a
// still-unreconciled temporary row — is unsafe to write.
function resolveLiveEntry(
  captured: UnifiedActivityEntry,
  entries: readonly UnifiedActivityEntry[],
): UnifiedActivityEntry | null {
  const sameWeek = entries.filter(
    (entry) => entry.week === captured.week && entry.item.foreign !== true,
  );
  const exact = sameWeek.find((entry) => entry.item.id === captured.item.id);
  if (exact) return exact;
  const stableId = captured.item.stableId;
  if (stableId == null || stableId === "") return null;
  const byStable = sameWeek.filter((entry) => entry.item.stableId === stableId);
  return byStable.length === 1 ? (byStable[0] ?? null) : null;
}

function removeWeekItem(
  entries: readonly UnifiedActivityEntry[],
  week: "current" | "next",
  itemId: string,
): KanbanItem[] {
  return weekItems(entries, week).filter((item) => item.id !== itemId);
}

interface UnifiedActivityEditingArgs {
  readonly entries: readonly UnifiedActivityEntry[];
  readonly readOnly: boolean;
  readonly onWeekItemsChange?:
    ((week: "current" | "next", items: KanbanItem[]) => void) | undefined;
}

interface UnifiedActivityEditing {
  readonly editState: UnifiedActivityEditState | null;
  readonly pendingDelete: UnifiedActivityEntry | null;
  readonly requestEdit: (entry: UnifiedActivityEntry) => void;
  readonly requestDelete: (entry: UnifiedActivityEntry) => void;
  readonly saveEdited: (next: KanbanItem) => void;
  readonly confirmDelete: () => void;
  readonly cancelEdit: () => void;
  readonly cancelDelete: () => void;
}

interface WeekChange {
  readonly week: "current" | "next";
  readonly items: KanbanItem[];
}

function editedWeek(
  next: KanbanItem,
  captured: UnifiedActivityEntry,
  entries: readonly UnifiedActivityEntry[],
): WeekChange | null {
  const live = resolveLiveEntry(captured, entries);
  if (!live || next.id !== captured.item.id) return null;
  const week = captured.week;
  const committed = { ...next, id: live.item.id, stableId: live.item.stableId };
  return { week, items: replaceWeekItem(entries, week, committed) };
}

function deletedWeek(
  captured: UnifiedActivityEntry,
  entries: readonly UnifiedActivityEntry[],
): WeekChange | null {
  const live = resolveLiveEntry(captured, entries);
  if (!live) return null;
  const week = captured.week;
  return { week, items: removeWeekItem(entries, week, live.item.id) };
}

// Foreign records are read-only regardless of the section's own lock, so both
// entry points bail before touching state.
function useEditTargets(readOnly: boolean) {
  const [editState, setEditState] = useState<UnifiedActivityEditState | null>(null);
  const [pendingDelete, setPendingDelete] = useState<UnifiedActivityEntry | null>(null);

  function requestEdit(entry: UnifiedActivityEntry) {
    if (readOnly || entry.item.foreign === true) return;
    setEditState((prev) => ({ entry, seq: (prev?.seq ?? 0) + 1 }));
  }

  function requestDelete(entry: UnifiedActivityEntry) {
    if (readOnly || entry.item.foreign === true) return;
    setPendingDelete(entry);
  }

  function cancelEdit() {
    setEditState(null);
  }

  function cancelDelete() {
    setPendingDelete(null);
  }

  const state = { editState, pendingDelete };
  return { ...state, requestEdit, requestDelete, cancelEdit, cancelDelete };
}

// A commit that cannot find its live row must neither emit an unchanged
// write nor close the dialog over the user's unsaved input.
function useWeekCommit(onWeekItemsChange: UnifiedActivityEditingArgs["onWeekItemsChange"]) {
  const t = useTranslations("leadBoard");
  return (change: WeekChange | null, close: () => void) => {
    if (!change || !onWeekItemsChange) {
      toast.error(t("activity.recordChanged"));
      return;
    }
    onWeekItemsChange(change.week, change.items);
    close();
  };
}

export function useUnifiedActivityEditing({
  entries,
  readOnly,
  onWeekItemsChange,
}: UnifiedActivityEditingArgs): UnifiedActivityEditing {
  const commit = useWeekCommit(onWeekItemsChange);
  const targets = useEditTargets(readOnly);
  const { editState, pendingDelete, cancelEdit, cancelDelete } = targets;

  function saveEdited(next: KanbanItem) {
    if (readOnly || !editState) return;
    commit(editedWeek(next, editState.entry, entries), cancelEdit);
  }

  function confirmDelete() {
    if (readOnly || !pendingDelete) return;
    commit(deletedWeek(pendingDelete, entries), cancelDelete);
  }

  return { ...targets, saveEdited, confirmDelete };
}
