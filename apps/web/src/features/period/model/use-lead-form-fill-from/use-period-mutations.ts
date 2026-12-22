"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { invalidatePeriodLifecycle } from "../../../../shared/lib/query/cache-keys";
import type { TRPCMutationResult, TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";

// Server messages pipe through verbatim (overlap ranges, policy rejections, etc.).
function notifyError(err: { readonly message: string }) {
  toast.error(err.message);
}

type NotifyDone = (message: string, closeDialog?: () => void) => () => void;

function usePeriodDoneNotifier(): NotifyDone {
  const trpc = useTRPC();
  const qc = useQueryClient();

  return (message, closeDialog) => () => {
    invalidatePeriodLifecycle(qc, trpc);
    toast.success(message);
    closeDialog?.();
  };
}

// Publish, reopen and archive dismiss their confirmation only after the
// transition succeeds; a failure is read from the mutation by the open dialog.
function usePeriodStateMutations(
  notifyDone: NotifyDone,
  callbacks: {
    readonly onPublishSuccess: () => void;
    readonly onReopenSuccess: () => void;
    readonly onArchiveSuccess: () => void;
  },
) {
  const t = useTranslations("leadPeriod");
  const trpc = useTRPC();

  return {
    publishMut: useMutation(
      trpc.period.publish.mutationOptions({
        onSuccess: notifyDone(t("errors.periodPublished"), callbacks.onPublishSuccess),
      }),
    ),
    reopenMut: useMutation(
      trpc.period.reopen.mutationOptions({
        onSuccess: notifyDone(t("errors.periodReopened"), callbacks.onReopenSuccess),
      }),
    ),
    archiveMut: useMutation(
      trpc.admin.archivePeriod.mutationOptions({
        onSuccess: notifyDone(t("errors.periodArchived"), callbacks.onArchiveSuccess),
      }),
    ),
    unarchiveMut: useMutation(
      trpc.admin.unarchivePeriod.mutationOptions({
        onSuccess: notifyDone(t("errors.periodUnarchived")),
        onError: notifyError,
      }),
    ),
  };
}

// Record edits driven from a dialog, which the injected callback closes.
function usePeriodRecordMutations(
  notifyDone: NotifyDone,
  onCreateSuccess: () => void,
  onEditSuccess: () => void,
  onDeleteSuccess: () => void,
) {
  const t = useTranslations("leadPeriod");
  const trpc = useTRPC();

  return {
    createMut: useMutation(
      trpc.admin.createPeriodManual.mutationOptions({
        onSuccess: notifyDone(t("errors.periodCreated"), onCreateSuccess),
        onError: notifyError,
      }),
    ),
    updateMut: useMutation(
      trpc.admin.updatePeriodManual.mutationOptions({
        onSuccess: notifyDone(t("errors.periodUpdated"), onEditSuccess),
        onError: notifyError,
      }),
    ),
    deleteMut: useMutation(
      trpc.admin.deleteReport.mutationOptions({
        onSuccess: notifyDone(t("errors.periodDeleted"), onDeleteSuccess),
        onError: notifyError,
      }),
    ),
  };
}

export interface PeriodMutations {
  readonly publishMut: TRPCMutationResult<TRPCProxy["period"]["publish"]>;
  readonly reopenMut: TRPCMutationResult<TRPCProxy["period"]["reopen"]>;
  readonly archiveMut: TRPCMutationResult<TRPCProxy["admin"]["archivePeriod"]>;
  readonly unarchiveMut: TRPCMutationResult<TRPCProxy["admin"]["unarchivePeriod"]>;
  readonly createMut: TRPCMutationResult<TRPCProxy["admin"]["createPeriodManual"]>;
  readonly updateMut: TRPCMutationResult<TRPCProxy["admin"]["updatePeriodManual"]>;
  readonly deleteMut: TRPCMutationResult<TRPCProxy["admin"]["deleteReport"]>;
}

interface PeriodMutationCallbacks {
  readonly onCreateSuccess: () => void;
  readonly onEditSuccess: () => void;
  readonly onPublishSuccess: () => void;
  readonly onReopenSuccess: () => void;
  readonly onArchiveSuccess: () => void;
  readonly onDeleteSuccess: () => void;
}

// Periods-tab lifecycle mutations; dialog close via injected success callbacks.
export function usePeriodMutations({
  onCreateSuccess,
  onEditSuccess,
  onPublishSuccess,
  onReopenSuccess,
  onArchiveSuccess,
  onDeleteSuccess,
}: PeriodMutationCallbacks): PeriodMutations {
  const notifyDone = usePeriodDoneNotifier();
  const stateMutations = usePeriodStateMutations(notifyDone, {
    onPublishSuccess,
    onReopenSuccess,
    onArchiveSuccess,
  });
  const recordMutations = usePeriodRecordMutations(
    notifyDone,
    onCreateSuccess,
    onEditSuccess,
    onDeleteSuccess,
  );

  return { ...stateMutations, ...recordMutations };
}
