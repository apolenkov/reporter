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

type Trpc = ReturnType<typeof useTRPC>;

interface UserWriteHandlers {
  t: ReturnType<typeof useTranslations>;
  locale: ReturnType<typeof useAppLocale>;
  qc: ReturnType<typeof useQueryClient>;
  refusal: ReturnType<typeof useRecordChangedRefusal>;
  onSaved: () => void;
}

/** Options of the four Users tab writes, with invalidation and toasts wired in. */
function userWriteOptions(trpc: Trpc, h: UserWriteHandlers) {
  const onSuccess = (message: string, after?: () => void) => () => {
    invalidateAdmin(h.qc, trpc);
    toast.success(message);
    after?.();
  };
  const onError = (prefix: string) => (err: unknown) =>
    toast.error(formatAdminMutationError(prefix, err, h.locale));

  return {
    save: trpc.admin.saveUser.mutationOptions({
      // The open form shows the failure.
      onSuccess: onSuccess(h.t("users.toastSaved"), h.onSaved),
    }),
    remove: trpc.admin.deleteUser.mutationOptions({
      onSuccess: onSuccess(h.t("users.toastDeleted")),
      onError: onError(h.t("mutationErrors.deleteUser")),
    }),
    deactivate: trpc.admin.deactivateUser.mutationOptions({
      // The open confirmation shows any other failure with Retry.
      onSuccess: onSuccess(h.t("users.toastDeactivated")),
      onError: h.refusal(),
    }),
    activate: trpc.admin.activateUser.mutationOptions({
      onSuccess: onSuccess(h.t("users.toastActivated")),
      onError: h.refusal(onError(h.t("mutationErrors.activateUser"))),
    }),
  };
}

export function useUserMutations(onSaved: () => void): UserMutations {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const refusal = useRecordChangedRefusal(() => {
    invalidateAdmin(qc, trpc);
  });
  const options = userWriteOptions(trpc, { t, locale, qc, refusal, onSaved });

  const saveUserMut = useMutation(options.save);
  const deleteUserMut = useMutation(options.remove);
  const deactivateUserMut = useMutation(options.deactivate);
  const activateUserMut = useMutation(options.activate);

  return { saveUserMut, deleteUserMut, deactivateUserMut, activateUserMut };
}
