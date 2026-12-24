"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useTranslations } from "../../../i18n/provider";
import { toastMutationError } from "../../../shared/lib/errors/mutation-error-message";
import type { TRPCMutationResult, TRPCProxy } from "../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { useRecordChangedRefusal } from "./mutation-reasons/use-record-changed-refusal";

// Activities live outside admin.snapshot, so `invalidateAdmin` would refetch
// six unrelated caches and still miss the list this tab reads.
interface ActivityMutations {
  readonly createMut: TRPCMutationResult<TRPCProxy["projectActivity"]["create"]>;
  readonly updateMut: TRPCMutationResult<TRPCProxy["projectActivity"]["update"]>;
  readonly archiveMut: TRPCMutationResult<TRPCProxy["projectActivity"]["archive"]>;
}

export function useActivityMutations(onSaved: () => void): ActivityMutations {
  const t = useTranslations("adminCore");
  const trpc = useTRPC();
  const qc = useQueryClient();

  const invalidateList = () => qc.invalidateQueries(trpc.projectActivity.list.pathFilter());
  const refusal = useRecordChangedRefusal(invalidateList);

  const createMut = useMutation(
    trpc.projectActivity.create.mutationOptions({
      onSuccess: async () => {
        await invalidateList();
        toast.success(t("activities.toastSaved"));
        onSaved();
      },
    }),
  );

  const updateMut = useMutation(
    trpc.projectActivity.update.mutationOptions({
      onSuccess: async () => {
        await invalidateList();
        toast.success(t("activities.toastSaved"));
        onSaved();
      },
    }),
  );

  const archiveMut = useMutation(
    trpc.projectActivity.archive.mutationOptions({
      onSuccess: async (_data, variables) => {
        await invalidateList();
        toast.success(
          variables.archived ? t("activities.toastArchived") : t("activities.toastRestored"),
        );
      },
      // An archive has its window open for the reason; a restore has no window.
      onError: (error, variables) =>
        refusal(
          variables.archived ? undefined : toastMutationError(t("activities.toastUpdateFailed")),
        )(error),
    }),
  );

  return { createMut, updateMut, archiveMut };
}
