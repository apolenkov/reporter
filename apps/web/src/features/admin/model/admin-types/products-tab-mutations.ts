import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { toastMutationError } from "../../../../shared/lib/errors/mutation-error-message";
import { invalidateAdmin } from "../../../../shared/lib/query/cache-keys";
import type { TRPCMutationResult, TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { useRecordChangedRefusal } from "../mutation-reasons/use-record-changed-refusal";

// Save/archive mutations for the Products tab: each wires cache invalidation
// and toast feedback so the tab only has to call `.mutate`.
interface ProductMutations {
  readonly saveProjectMut: TRPCMutationResult<TRPCProxy["admin"]["saveProject"]>;
  readonly deleteProjectMut: TRPCMutationResult<TRPCProxy["admin"]["deleteProject"]>;
  /** Refusal handler of a restore, which has no open form. */
  readonly refusal: ReturnType<typeof useRecordChangedRefusal>;
}

export function useProductMutations(onSaved: () => void): ProductMutations {
  const t = useTranslations("adminCore");
  const trpc = useTRPC();
  const qc = useQueryClient();
  const refusal = useRecordChangedRefusal(() => invalidateAdmin(qc, trpc));

  const saveProjectMut = useMutation(
    trpc.admin.saveProject.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("products.toastSaved"));
        onSaved();
      },
    }),
  );

  const deleteProjectMut = useMutation(
    trpc.admin.deleteProject.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("products.toastArchived"));
      },
      onError: refusal(toastMutationError(t("products.toastArchiveFailed"))),
    }),
  );

  return { saveProjectMut, deleteProjectMut, refusal };
}
