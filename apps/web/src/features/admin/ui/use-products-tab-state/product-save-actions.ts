import type { AdminProjectSaveInput } from "@weeklyreport/shared";
import { toast } from "sonner";

import { toAdminProjectInput, UnresolvedProjectLeadError } from "../../model/admin-types/admin";
import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import type { ProductFormData } from "../../model/admin-types/product-form";

interface ProductSaveContext {
  readonly form: ProductFormData;
  readonly editingProduct: AdminProductView | null;
  readonly getUserById: (id: string) => AdminUserView | undefined;
  readonly saveProject: (
    input: ReturnType<typeof toAdminProjectInput> | AdminProjectSaveInput,
  ) => void;
  readonly restoreProject: (
    input: ReturnType<typeof toAdminProjectInput> | AdminProjectSaveInput,
  ) => void;
  readonly unresolvedLeadMessage: string;
}

interface ProjectWrite {
  readonly fields: { name: string; leadOwnerId: string; archived: boolean };
  readonly existing: AdminProductView | null;
  readonly send: ProductSaveContext["saveProject"];
}

interface ProductSaveActions {
  readonly handleSave: () => boolean;
  readonly handleRestore: (product: AdminProductView) => boolean;
}

// Only an unresolved lead is recoverable here — the draft may hold a stale
// owner id after a users refresh. Anything else escapes to the caller.
function writeProject(context: ProductSaveContext, { fields, existing, send }: ProjectWrite) {
  if (existing?.assignedLeads && existing.updatedAt && !fields.leadOwnerId) {
    send({
      id: existing.id,
      name: fields.name.trim(),
      archived: fields.archived,
      keepLeads: true,
      expectedUpdatedAt: new Date(existing.updatedAt),
    });
    return true;
  }
  try {
    const input = toAdminProjectInput(
      { ...fields, leadName: context.getUserById(fields.leadOwnerId)?.name },
      existing?.id,
      existing?.updatedAt,
    );
    send(input);
    return true;
  } catch (error) {
    if (!(error instanceof UnresolvedProjectLeadError)) throw error;
    toast.error(context.unresolvedLeadMessage);
    return false;
  }
}

// Save and restore write the same admin project payload; restore differs only
// by forcing `archived: false` on an existing row.
export function productSaveActions(context: ProductSaveContext): ProductSaveActions {
  const { form, editingProduct, saveProject, restoreProject } = context;
  return {
    handleSave: () =>
      writeProject(context, {
        fields: {
          name: form.name,
          leadOwnerId: form.leadId,
          archived: editingProduct?.status === "archived",
        },
        existing: editingProduct,
        send: saveProject,
      }),
    handleRestore: (product: AdminProductView) =>
      writeProject(context, {
        fields: { name: product.name, leadOwnerId: product.leadOwnerId, archived: false },
        existing: product,
        send: restoreProject,
      }),
  };
}
