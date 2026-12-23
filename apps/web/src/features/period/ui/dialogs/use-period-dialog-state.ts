"use client";

import type { PeriodListItem } from "@weeklyreport/shared";
import { useEffect, useRef, useState } from "react";

type Trigger = HTMLElement | null | undefined;

export interface PeriodDialogState {
  readonly showCreate: boolean;
  readonly editingRow: PeriodListItem | null;
  readonly publishConfirm: PeriodListItem | null;
  readonly reopenConfirm: PeriodListItem | null;
  readonly archiveConfirm: PeriodListItem | null;
  readonly deleteConfirm: PeriodListItem | null;
  readonly openCreate: () => void;
  readonly closeCreate: () => void;
  readonly openEdit: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
  readonly closeEdit: () => void;
  readonly requestPublish: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
  readonly closePublish: () => void;
  readonly requestReopen: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
  readonly closeReopen: () => void;
  readonly requestArchive: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
  readonly closeArchive: () => void;
  readonly requestDelete: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
  readonly closeDelete: () => void;
}

// Captures the opener so focus can return after the corresponding dialog closes.
function useRestoreFocusOnClose(openState: unknown) {
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openState && triggerRef.current) {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [openState]);

  return (trigger?: Trigger) => {
    triggerRef.current = trigger ?? (document.activeElement as HTMLElement);
  };
}

export function usePeriodDialogState(): PeriodDialogState {
  const [showCreate, setShowCreate] = useState(false);
  const [editingRow, setEditingRow] = useState<PeriodListItem | null>(null);
  const [publishConfirm, setPublishConfirm] = useState<PeriodListItem | null>(null);
  const [reopenConfirm, setReopenConfirm] = useState<PeriodListItem | null>(null);
  const [archiveConfirm, setArchiveConfirm] = useState<PeriodListItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<PeriodListItem | null>(null);
  const captureCreateTrigger = useRestoreFocusOnClose(showCreate);
  const captureEditTrigger = useRestoreFocusOnClose(editingRow);
  const capturePublishTrigger = useRestoreFocusOnClose(publishConfirm);
  const captureReopenTrigger = useRestoreFocusOnClose(reopenConfirm);
  const captureArchiveTrigger = useRestoreFocusOnClose(archiveConfirm);
  const captureDeleteTrigger = useRestoreFocusOnClose(deleteConfirm);

  return {
    showCreate,
    editingRow,
    publishConfirm,
    reopenConfirm,
    archiveConfirm,
    deleteConfirm,
    openCreate: () => {
      captureCreateTrigger();
      setShowCreate(true);
    },
    closeCreate: () => setShowCreate(false),
    openEdit: (row, trigger) => {
      captureEditTrigger(trigger);
      setEditingRow(row);
    },
    closeEdit: () => setEditingRow(null),
    requestPublish: (row, trigger) => {
      capturePublishTrigger(trigger);
      setPublishConfirm(row);
    },
    closePublish: () => setPublishConfirm(null),
    requestReopen: (row, trigger) => {
      captureReopenTrigger(trigger);
      setReopenConfirm(row);
    },
    closeReopen: () => setReopenConfirm(null),
    requestArchive: (row, trigger) => {
      captureArchiveTrigger(trigger);
      setArchiveConfirm(row);
    },
    closeArchive: () => setArchiveConfirm(null),
    requestDelete: (row, trigger) => {
      captureDeleteTrigger(trigger);
      setDeleteConfirm(row);
    },
    closeDelete: () => setDeleteConfirm(null),
  };
}
