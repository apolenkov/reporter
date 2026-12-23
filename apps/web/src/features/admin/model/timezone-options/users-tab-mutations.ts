import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { invalidateAdmin } from "../../../../shared/lib/query/cache-keys";
import type { TRPCMutationResult, TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { formatAdminMutationError } from "../mutation-reasons/admin-mutation-error";
import { useRecordChangedRefusal } from "../mutation-reasons/use-record-changed-refusal";

// Each mutation wires its own cache invalidation and toast feedback so the
// Users tab component only has to call `.mutate`.
interface UserMutations {
  readonly saveUserMut: TRPCMutationResult<TRPCProxy["admin"]["saveUser"]>;
  readonly deleteUserMut: TRPCMutationResult<TRPCProxy["admin"]["deleteUser"]>;
  readonly deactivateUserMut: TRPCMutationResult<TRPCProxy["admin"]["deactivateUser"]>;
  readonly activateUserMut: TRPCMutationResult<TRPCProxy["admin"]["activateUser"]>;
}

export function useUserMutations(onSaved: () => void): UserMutations {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const refusal = useRecordChangedRefusal(() => {
    invalidateAdmin(qc, trpc);
  });

  const onSuccess = (message: string, after?: () => void) => () => {
    invalidateAdmin(qc, trpc);
    toast.success(message);
    after?.();
  };
  const onError = (prefix: string) => (err: unknown) =>
    toast.error(formatAdminMutationError(prefix, err, locale));

  const saveUserMut = useMutation(
    trpc.admin.saveUser.mutationOptions({
      // The open form shows the failure.
      onSuccess: onSuccess(t("users.toastSaved"), onSaved),
    }),
  );

  const deleteUserMut = useMutation(
    trpc.admin.deleteUser.mutationOptions({
      onSuccess: onSuccess(t("users.toastDeleted")),
      onError: onError(t("mutationErrors.deleteUser")),
    }),
  );

  const deactivateUserMut = useMutation(
    trpc.admin.deactivateUser.mutationOptions({
      // The open confirmation shows any other failure with Retry.
      onSuccess: onSuccess(t("users.toastDeactivated")),
      onError: refusal(),
    }),
  );

  const activateUserMut = useMutation(
    trpc.admin.activateUser.mutationOptions({
      onSuccess: onSuccess(t("users.toastActivated")),
      onError: refusal(onError(t("mutationErrors.activateUser"))),
    }),
  );

  return { saveUserMut, deleteUserMut, deactivateUserMut, activateUserMut };
}
