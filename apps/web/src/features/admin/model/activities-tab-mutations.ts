"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { toastMutationError } from "../../../shared/lib/errors/mutation-error-message";
import type { TRPCMutationResult, TRPCProxy } from "../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";

// Activities live outside admin.snapshot, so `invalidateAdmin` would refetch
// six unrelated caches and still miss the list this tab reads.
interface ActivityMutations {
  readonly createMut: TRPCMutationResult<TRPCProxy["projectActivity"]["create"]>;
  readonly updateMut: TRPCMutationResult<TRPCProxy["projectActivity"]["update"]>;
  readonly archiveMut: TRPCMutationResult<TRPCProxy["projectActivity"]["archive"]>;
}

export function useActivityMutations(onSaved: () => void): ActivityMutations {
  const trpc = useTRPC();
  const qc = useQueryClient();

  const invalidateList = () => qc.invalidateQueries(trpc.projectActivity.list.pathFilter());

  const createMut = useMutation(
    trpc.projectActivity.create.mutationOptions({
      onSuccess: async () => {
        await invalidateList();
        toast.success("Activity saved");
        onSaved();
      },
      onError: toastMutationError("Failed to save activity"),
    }),
  );

  const updateMut = useMutation(
    trpc.projectActivity.update.mutationOptions({
      onSuccess: async () => {
        await invalidateList();
        toast.success("Activity saved");
        onSaved();
      },
      onError: toastMutationError("Failed to save activity"),
    }),
  );

  const archiveMut = useMutation(
    trpc.projectActivity.archive.mutationOptions({
      onSuccess: async (_data, variables) => {
        await invalidateList();
        toast.success(variables.archived ? "Activity archived" : "Activity restored");
      },
      onError: toastMutationError("Failed to update activity"),
    }),
  );

  return { createMut, updateMut, archiveMut };
}
