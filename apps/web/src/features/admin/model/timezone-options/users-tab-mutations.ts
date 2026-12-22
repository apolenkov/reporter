import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { invalidateAdmin } from "../../../../shared/lib/query/cache-keys";
import type { TRPCMutationResult, TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";

// Each mutation wires its own cache invalidation and toast feedback so the
// Users tab component only has to call `.mutate`.
const onError = (err: { message: string }) => toast.error(err.message);

interface UserMutations {
  readonly saveUserMut: TRPCMutationResult<TRPCProxy["admin"]["saveUser"]>;
  readonly deleteUserMut: TRPCMutationResult<TRPCProxy["admin"]["deleteUser"]>;
  readonly deactivateUserMut: TRPCMutationResult<TRPCProxy["admin"]["deactivateUser"]>;
  readonly activateUserMut: TRPCMutationResult<TRPCProxy["admin"]["activateUser"]>;
}

export function useUserMutations(onSaved: () => void): UserMutations {
  const t = useTranslations("adminCore");
  const trpc = useTRPC();
  const qc = useQueryClient();

  const onSuccess = (message: string, after?: () => void) => () => {
    invalidateAdmin(qc, trpc);
    toast.success(message);
    after?.();
  };

  const saveUserMut = useMutation(
    trpc.admin.saveUser.mutationOptions({
      onSuccess: onSuccess(t("users.toastSaved"), onSaved),
      onError,
    }),
  );

  const deleteUserMut = useMutation(
    trpc.admin.deleteUser.mutationOptions({
      onSuccess: onSuccess(t("users.toastDeleted")),
      onError,
    }),
  );

  const deactivateUserMut = useMutation(
    trpc.admin.deactivateUser.mutationOptions({
      // The open confirmation shows the failure with Retry.
      onSuccess: onSuccess(t("users.toastDeactivated")),
    }),
  );

  const activateUserMut = useMutation(
    trpc.admin.activateUser.mutationOptions({
      onSuccess: onSuccess(t("users.toastActivated")),
      onError,
    }),
  );

  return { saveUserMut, deleteUserMut, deactivateUserMut, activateUserMut };
}
