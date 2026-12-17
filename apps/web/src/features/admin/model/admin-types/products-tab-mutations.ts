import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { toastMutationError } from "../../../../shared/lib/errors/mutation-error-message";
import { invalidateAdmin } from "../../../../shared/lib/query/cache-keys";
import type { TRPCMutationResult, TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";

// Save/archive mutations for the Products tab: each wires cache invalidation
// and toast feedback so the tab only has to call `.mutate`.
interface ProductMutations {
  readonly saveProjectMut: TRPCMutationResult<TRPCProxy["admin"]["saveProject"]>;
  readonly deleteProjectMut: TRPCMutationResult<TRPCProxy["admin"]["deleteProject"]>;
}

export function useProductMutations(onSaved: () => void): ProductMutations {
  const t = useTranslations("adminCore");
  const trpc = useTRPC();
  const qc = useQueryClient();

  const saveProjectMut = useMutation(
    trpc.admin.saveProject.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("products.toastSaved"));
        onSaved();
      },
      onError: toastMutationError(t("products.toastSaveFailed")),
    }),
  );

  const deleteProjectMut = useMutation(
    trpc.admin.deleteProject.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("products.toastArchived"));
      },
      onError: toastMutationError(t("products.toastArchiveFailed")),
    }),
  );

  return { saveProjectMut, deleteProjectMut };
}
