"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import type {
  CreateSeed,
  EditableListDialogState,
  UseEditableListDialogResult,
} from "./editable-list-dialog.types";

interface UseEditableListDialogOptions {
  readonly readOnly: boolean;
  // External "+ Add" counter; 0 = idle. Each increment opens create mode.
  readonly addSignal: number;
  // Seed product for signal-opened create mode. Stays in the effect deps —
  // canonical across all four section copies.
  readonly seedProductId?: string | undefined;
  // Activity is the fallback parent when no product seed exists.
  readonly seedActivityId?: string | undefined;
  // current/next-week require a product or activity parent to open from the
  // signal; risks/decisions do not.
  readonly requireSeed?: boolean | undefined;
  // Kept outside a lazy dialog module so a click before its chunk loads is
  // still handled when the dialog mounts. Defaults to a local mount-time seed.
  readonly handledSignalRef?: { current: number } | undefined;
}

// Sentinel meaning the add-signal effect has not yet handled any signal.
const NO_SIGNAL_HANDLED = 0;

function createModeState<TEntity>(seed?: CreateSeed): EditableListDialogState<TEntity> {
  return {
    open: true,
    mode: "create",
    ...(seed?.productId === undefined ? {} : { seedProductId: seed.productId }),
    ...(seed?.activityId === undefined ? {} : { seedActivityId: seed.activityId }),
  };
}

function buildDialogKey<TEntity extends { id: string }>(
  openSeq: number,
  state: EditableListDialogState<TEntity>,
): string {
  const target = state.open && state.mode === "edit" ? state.entity.id : "new";
  return `${openSeq}-${target}`;
}

function usePendingDelete<TEntity>(readOnly: boolean) {
  const [pendingDelete, setPendingDelete] = useState<TEntity | null>(null);
  const requestDelete = useCallback(
    (entity: TEntity) => {
      if (readOnly) return;
      setPendingDelete(entity);
    },
    [readOnly],
  );
  const clearPendingDelete = useCallback(() => {
    setPendingDelete(null);
  }, []);
  return { pendingDelete, requestDelete, clearPendingDelete };
}

function useDialogStateWithSequence<TEntity extends { id: string }>() {
  type DialogState = EditableListDialogState<TEntity>;
  const [dialogState, setDialogState] = useReducer(
    // useReducer reducer: React passes the current state first; the action value wins.
    (_current: DialogState, next: DialogState) => next,
    { open: false },
  );
  // Monotonic counter so repeated opens of the same entity get a fresh key
  // even when entity.id is unchanged (prevents stale state in the dialog).
  const [openSeq, advanceOpenSeq] = useReducer((value: number) => value + 1, 0);
  const show = useCallback((next: DialogState) => {
    advanceOpenSeq();
    setDialogState(next);
  }, []);
  const close = useCallback(() => {
    setDialogState({ open: false });
  }, []);
  return { dialogState, openSeq, show, close };
}

// The callbacks follow readOnly so every caller uses the current edit guard.
function useGuardedOpeners<TEntity>(
  readOnly: boolean,
  show: (next: EditableListDialogState<TEntity>) => void,
) {
  const openCreate = useCallback(
    (seed?: CreateSeed) => {
      if (readOnly) return;
      show(createModeState<TEntity>(seed));
    },
    [readOnly, show],
  );
  const openEdit = useCallback(
    (entity: TEntity) => {
      if (readOnly) return;
      show({ open: true, mode: "edit", entity });
    },
    [readOnly, show],
  );
  return { openCreate, openEdit };
}

// The product wins: an activity seeds the dialog only without one.
function signalSeed(
  productId: string | undefined,
  activityId: string | undefined,
): CreateSeed | undefined {
  if (productId !== undefined) return { productId };
  return activityId === undefined ? undefined : { activityId };
}

function useAddSignal<TEntity>(
  {
    readOnly,
    addSignal,
    seedProductId,
    seedActivityId,
    requireSeed = false,
    handledSignalRef,
  }: UseEditableListDialogOptions,
  show: (next: EditableListDialogState<TEntity>) => void,
): void {
  // Seed from mount-time addSignal, not 0: slides/edit remounts while LeadForm
  // keeps a stale non-zero counter; only a later increment should open create.
  // See lead-dialog-lifecycle.
  const localLastHandledSignal = useRef(addSignal);
  const lastHandledSignal = handledSignalRef ?? localLastHandledSignal;

  useEffect(() => {
    if (addSignal === NO_SIGNAL_HANDLED || addSignal <= lastHandledSignal.current) return;
    const lacksSeed = requireSeed && !seedProductId && !seedActivityId;
    if (readOnly || lacksSeed) return;
    lastHandledSignal.current = addSignal;
    show(createModeState<TEntity>(signalSeed(seedProductId, seedActivityId)));
  }, [addSignal, lastHandledSignal, readOnly, seedProductId, seedActivityId, requireSeed, show]);
}

export function useEditableListDialog<TEntity extends { id: string }>(
  options: UseEditableListDialogOptions,
): UseEditableListDialogResult<TEntity> {
  const { readOnly } = options;
  const { dialogState, openSeq, show, close } = useDialogStateWithSequence<TEntity>();
  const { openCreate, openEdit } = useGuardedOpeners<TEntity>(readOnly, show);
  const { pendingDelete, requestDelete, clearPendingDelete } = usePendingDelete<TEntity>(readOnly);
  useAddSignal<TEntity>(options, show);

  return {
    dialogState,
    dialogKey: buildDialogKey(openSeq, dialogState),
    openCreate,
    openEdit,
    close,
    pendingDelete,
    requestDelete,
    clearPendingDelete,
  };
}
