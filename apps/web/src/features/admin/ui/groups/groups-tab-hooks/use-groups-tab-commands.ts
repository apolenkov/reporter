"use client";

import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../../../shared/lib/errors/client-error-reporting";
import { mutationFailure } from "../../../../../shared/lib/errors/mutation-error-message";
import { invalidateAdmin } from "../../../../../shared/lib/query/cache-keys";
import {
  isRecordChangedError,
  type TRPCMutationResult,
  type TRPCProxy,
} from "../../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../../shared/lib/trpc/trpc-context";
import { expectedUpdatedAtField } from "../../../model/admin-form-inputs";
import type { AdminGroupView } from "../../../model/admin-types/admin-types";
import { useRecordChangedRefusal } from "../../../model/mutation-reasons/use-record-changed-refusal";
import { useFreshAdminRecord } from "../../entity-dialog/use-fresh-admin-record";
import type { GroupDialogState } from "../use-group-dialog-state";
import { useGroupSave } from "../use-group-save";

interface GroupArchiveContext {
  readonly dialog: GroupDialogState;
  readonly t: AppTranslator<"adminCore">;
  readonly locale: AppLocale;
  readonly qc: QueryClient;
  readonly trpc: TRPCProxy;
  readonly refusal: ReturnType<typeof useRecordChangedRefusal>;
}

type GroupArchiveMutation = TRPCMutationResult<TRPCProxy["admin"]["archiveReportingGroup"]>;
type GroupRestoreMutation = TRPCMutationResult<TRPCProxy["admin"]["saveReportingGroup"]>;

interface GroupArchiveActionsInput {
  readonly dialog: GroupDialogState;
  readonly t: AppTranslator<"adminCore">;
  readonly archiveGroupMut: GroupArchiveMutation;
  readonly restoreGroupMut: GroupRestoreMutation;
  readonly restore: (group: AdminGroupView) => void;
}

export interface GroupCommands {
  readonly isSaving: boolean;
  readonly saveFailure: string | undefined;
  readonly recordChanged: boolean;
  readonly showLatest: () => Promise<void>;
  readonly restoringId: string | undefined;
  readonly isArchiving: boolean;
  readonly archiveFailure: string | undefined;
  readonly openArchive: (group: AdminGroupView, trigger?: HTMLButtonElement) => void;
  readonly archive: () => void;
  readonly restore: (group: AdminGroupView) => void;
  readonly openDialog: (group: AdminGroupView | null) => void;
  readonly closeDialog: () => void;
  readonly save: () => void;
}

function archiveGroupInput(group: AdminGroupView) {
  return {
    groupId: group.id,
    ...expectedUpdatedAtField(group.updatedAt),
  };
}

function restoreGroupInput(group: AdminGroupView) {
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    archived: false,
    headUserId: group.headUserId,
    ...expectedUpdatedAtField(group.updatedAt),
  };
}

function useArchiveGroupMutation(context: GroupArchiveContext) {
  const { dialog, t, qc, trpc, refusal } = context;
  return useMutation(
    trpc.admin.archiveReportingGroup.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("groups.toastArchived"));
        dialog.closeArchive();
      },
      // The open window names the reason; a changed record needs a fresh row.
      onError: (error) => {
        if (isRecordChangedError(error)) dialog.closeArchive();
        return refusal()(error);
      },
    }),
  );
}

function useRestoreGroupMutation(context: GroupArchiveContext) {
  const { t, locale, qc, trpc, refusal } = context;
  return useMutation(
    trpc.admin.saveReportingGroup.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("groups.toastRestored"));
      },
      onError: refusal((err) => {
        toast.error(formatClientErrorMessage(t("groups.toastSaveFailed"), err, locale));
      }),
    }),
  );
}

function useRestoreGroupAction(restoreGroupMut: GroupRestoreMutation) {
  const restoreLock = useRef(false);
  return (group: AdminGroupView) => {
    if (restoreGroupMut.isPending || restoreLock.current) return;
    restoreLock.current = true;
    restoreGroupMut.mutate(restoreGroupInput(group), {
      onSettled: () => {
        restoreLock.current = false;
      },
    });
  };
}

function buildGroupArchiveActions(context: GroupArchiveActionsInput) {
  const { dialog, t, archiveGroupMut, restoreGroupMut, restore } = context;
  const { archiveTarget } = dialog;
  return {
    restoringId: restoreGroupMut.isPending ? restoreGroupMut.variables.id : undefined,
    isArchiving: archiveGroupMut.isPending,
    archiveFailure: mutationFailure(archiveGroupMut.error, t("mutationErrors.archiveGroup")),
    openArchive: (group: AdminGroupView, trigger?: HTMLButtonElement) => {
      archiveGroupMut.reset();
      dialog.openArchive(group, trigger);
    },
    archive: () => {
      if (!archiveTarget) return;
      archiveGroupMut.mutate(archiveGroupInput(archiveTarget));
    },
    restore,
  };
}

function useGroupArchiveActions(dialog: GroupDialogState) {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const refusal = useRecordChangedRefusal(() => {
    invalidateAdmin(qc, trpc);
  });
  const context: GroupArchiveContext = { dialog, t, locale, qc, trpc, refusal };
  const archiveGroupMut = useArchiveGroupMutation(context);
  const restoreGroupMut = useRestoreGroupMutation(context);
  const restore = useRestoreGroupAction(restoreGroupMut);
  return buildGroupArchiveActions({ dialog, t, archiveGroupMut, restoreGroupMut, restore });
}

function invalidateGroupProducts(qc: QueryClient, trpc: TRPCProxy) {
  return Promise.all([
    qc.invalidateQueries(trpc.admin.listGroupProducts.pathFilter()),
    qc.invalidateQueries(trpc.admin.listProductGroupOwnership.pathFilter()),
  ]);
}

// Pre-bound Save command: the dialog keeps the form state fresh on every render.
function saveGroupCommand(
  dialog: GroupDialogState,
  groupSave: ReturnType<typeof useGroupSave>,
): () => void {
  return () => {
    groupSave.save({ form: dialog.form, editingGroup: dialog.editingGroup });
  };
}

export function useGroupCommands(dialog: GroupDialogState): GroupCommands {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const groupSave = useGroupSave(dialog.closeDialog);
  const archiveActions = useGroupArchiveActions(dialog);
  const showLatest = useFreshAdminRecord({
    select: (snapshot) => snapshot.groups,
    recordId: dialog.editingGroup?.id,
    applyFresh: dialog.applyFreshGroup,
    resetSave: groupSave.reset,
    afterFresh: () => invalidateGroupProducts(qc, trpc),
  });
  return {
    isSaving: groupSave.isSaving,
    saveFailure: groupSave.failure,
    recordChanged: groupSave.recordChanged,
    showLatest,
    ...archiveActions,
    openDialog: (group: AdminGroupView | null) => {
      groupSave.reset();
      dialog.openDialog(group);
    },
    closeDialog: () => {
      groupSave.reset();
      dialog.closeDialog();
    },
    save: saveGroupCommand(dialog, groupSave),
  };
}
