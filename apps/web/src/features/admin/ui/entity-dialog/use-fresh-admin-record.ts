"use client";

import { useQueryClient } from "@tanstack/react-query";

import { useAppLocale } from "../../../../i18n/provider";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { fetchAdminSnapshot } from "../../model/admin-types/admin";
import type { MappedAdminSnapshot } from "../../model/admin-types/admin-types";

interface ResettableDialog<Entity> {
  readonly openAdd: () => void;
  readonly openEdit: (entity: Entity) => void;
  readonly closeDialog: () => void;
}

/** Clears the last save refusal before reopening or closing the edit dialog. */
export function dialogActionsWithReset<Entity>(
  dialog: ResettableDialog<Entity>,
  reset: () => void,
): ResettableDialog<Entity> {
  return {
    openAdd: () => {
      reset();
      dialog.openAdd();
    },
    openEdit: (entity: Entity) => {
      reset();
      dialog.openEdit(entity);
    },
    closeDialog: () => {
      reset();
      dialog.closeDialog();
    },
  };
}

interface FreshAdminRecordArgs<T extends { readonly id: string }> {
  readonly select: (snapshot: MappedAdminSnapshot) => readonly T[];
  readonly recordId: string | null | undefined;
  readonly applyFresh: (record: T) => void;
  readonly resetSave: () => void;
  readonly afterFresh?: (() => Promise<unknown>) | undefined;
}

/** Loads the fresh server row into an open dialog and clears its refused save. */
export function useFreshAdminRecord<T extends { readonly id: string }>({
  select,
  recordId,
  applyFresh,
  resetSave,
  afterFresh,
}: FreshAdminRecordArgs<T>): () => Promise<void> {
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  return async () => {
    if (!recordId) return;
    const snapshot = await fetchAdminSnapshot(qc, trpc, locale);
    const fresh = select(snapshot).find((record) => record.id === recordId);
    if (!fresh) throw new Error("Record was not found while loading fresh data");
    applyFresh(fresh);
    resetSave();
    await afterFresh?.();
  };
}
