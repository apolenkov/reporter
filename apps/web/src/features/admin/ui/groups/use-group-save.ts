"use client";

import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { getClientErrorDetails } from "../../../../shared/lib/errors/client-error-reporting";
import {
  mutationErrorMessage,
  mutationFailure,
} from "../../../../shared/lib/errors/mutation-error-message";
import { invalidateAdmin } from "../../../../shared/lib/query/cache-keys";
import {
  isRecordChangedError,
  type TRPCMutationResult,
  type TRPCProxy,
} from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { toReportingGroupInput } from "../../model/admin-types/admin";
import type { AdminGroupView } from "../../model/admin-types/admin-types";
import type { GroupFormData } from "../../model/admin-types/group-form";
import { invalidateGroupProductOwnership } from "../../model/admin-types/group-products-invalidation";

class GroupProductsNotSavedError extends Error {
  override readonly name = "GroupProductsNotSavedError";
}

interface GroupSaveInput {
  readonly form: GroupFormData;
  readonly editingGroup: AdminGroupView | null;
}

interface SavedGroupRow {
  readonly id: string;
  readonly updatedAt: string | undefined;
}

interface SaveMutations {
  readonly group: TRPCMutationResult<TRPCProxy["admin"]["saveReportingGroup"]>;
  readonly attach: TRPCMutationResult<TRPCProxy["admin"]["attachProductToGroup"]>;
  readonly detach: TRPCMutationResult<TRPCProxy["admin"]["detachProductFromGroup"]>;
}

function useSaveMutations(): SaveMutations {
  const trpc = useTRPC();
  return {
    group: useMutation(trpc.admin.saveReportingGroup.mutationOptions()),
    attach: useMutation(trpc.admin.attachProductToGroup.mutationOptions()),
    detach: useMutation(trpc.admin.detachProductFromGroup.mutationOptions()),
  };
}

async function saveProducts(
  { attach, detach }: SaveMutations,
  groupId: string,
  changes: GroupFormData["productChanges"],
): Promise<void> {
  try {
    for (const [productId, attached] of Object.entries(changes)) {
      await (attached ? attach : detach).mutateAsync({ groupId, productId });
    }
  } catch (error) {
    throw new GroupProductsNotSavedError("Group products were not saved", { cause: error });
  }
}

interface SaveContext {
  readonly mutations: SaveMutations;
  readonly known: AdminGroupView | SavedGroupRow | null;
  readonly remember: (row: SavedGroupRow) => void;
}

async function saveGroupWithProducts(
  { mutations, known, remember }: SaveContext,
  form: GroupFormData,
): Promise<void> {
  const input = toReportingGroupInput(
    { ...form, headUserId: form.headUserId === "" ? null : form.headUserId },
    known?.id,
    known?.updatedAt,
  );
  const { updatedAt } = await mutations.group.mutateAsync(input);
  remember({ id: input.id, updatedAt: updatedAt?.toISOString() });
  await saveProducts(mutations, input.id, form.productChanges);
}

function refreshGroupData(qc: QueryClient, trpc: TRPCProxy) {
  invalidateAdmin(qc, trpc);
  return Promise.all([
    qc.invalidateQueries(trpc.admin.listGroupProducts.pathFilter()),
    invalidateGroupProductOwnership(qc, trpc),
  ]);
}

function useSaveAllGroup(onSaved: () => void) {
  const t = useTranslations("adminCore");
  const trpc = useTRPC();
  const qc = useQueryClient();
  const mutations = useSaveMutations();
  // A retry after a product failure continues with the row this window has
  // already saved: its id and new version. reset() drops it with the window.
  const savedRowRef = useRef<SavedGroupRow | null>(null);

  const saveAll = useMutation({
    mutationFn: ({ form, editingGroup }: GroupSaveInput) => {
      const known = savedRowRef.current ?? editingGroup;
      const remember = (row: SavedGroupRow) => {
        savedRowRef.current = row;
      };
      return saveGroupWithProducts({ mutations, known, remember }, form);
    },
    onSuccess: () => {
      toast.success(t("groups.toastSaved"));
      onSaved();
    },
    onSettled: () => refreshGroupData(qc, trpc),
  });
  return { saveAll, savedRowRef };
}

function useSaveFailure(error: Parameters<typeof mutationFailure>[0]): string | undefined {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  if (!(error instanceof GroupProductsNotSavedError)) {
    return mutationFailure(error, t("groups.toastSaveFailed"));
  }
  return t("groups.toastProductsNotSaved", {
    reason: getClientErrorDetails(error.cause).isUnreachable
      ? common("clientErrors.unreachable")
      : mutationErrorMessage(error.cause, t("groups.productsTryAgain")),
  });
}

interface GroupSave {
  readonly isSaving: boolean;
  /** Why the last save failed; the dialog shows it next to its actions. */
  readonly failure: string | undefined;
  readonly recordChanged: boolean;
  readonly reset: () => void;
  readonly save: (input: GroupSaveInput) => void;
}

// Saves the group, then each changed product. The server treats a repeated
// attach or detach as done, so after a failure in the middle the same Save
// sends the whole choice again.
export function useGroupSave(onSaved: () => void): GroupSave {
  const { saveAll, savedRowRef } = useSaveAllGroup(onSaved);
  const { error } = saveAll;
  const failure = useSaveFailure(error);

  return {
    isSaving: saveAll.isPending,
    failure,
    recordChanged: isRecordChangedError(error),
    reset: () => {
      savedRowRef.current = null;
      saveAll.reset();
    },
    save: saveAll.mutate,
  };
}
