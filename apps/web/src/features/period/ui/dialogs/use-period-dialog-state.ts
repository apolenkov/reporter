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

function useCreateDialog() {
  const [showCreate, setShowCreate] = useState(false);
  const captureTrigger = useRestoreFocusOnClose(showCreate);
  return {
    showCreate,
    openCreate: () => {
      captureTrigger();
      setShowCreate(true);
    },
    closeCreate: () => {
      setShowCreate(false);
    },
  };
}

// One dialog opened for one period row.
function useRowDialog() {
  const [row, setRow] = useState<PeriodListItem | null>(null);
  const captureTrigger = useRestoreFocusOnClose(row);
  return {
    row,
    open: (next: PeriodListItem, trigger?: Trigger) => {
      captureTrigger(trigger);
      setRow(next);
    },
    close: () => {
      setRow(null);
    },
  };
}

export function usePeriodDialogState(): PeriodDialogState {
  const create = useCreateDialog();
  const edit = useRowDialog();
  const publish = useRowDialog();
  const reopen = useRowDialog();
  const archive = useRowDialog();
  const remove = useRowDialog();

  return {
    showCreate: create.showCreate,
    editingRow: edit.row,
    publishConfirm: publish.row,
    reopenConfirm: reopen.row,
    archiveConfirm: archive.row,
    deleteConfirm: remove.row,
    openCreate: create.openCreate,
    closeCreate: create.closeCreate,
    openEdit: edit.open,
    closeEdit: edit.close,
    requestPublish: publish.open,
    closePublish: publish.close,
    requestReopen: reopen.open,
    closeReopen: reopen.close,
    requestArchive: archive.open,
    closeArchive: archive.close,
    requestDelete: remove.open,
    closeDelete: remove.close,
  };
}
