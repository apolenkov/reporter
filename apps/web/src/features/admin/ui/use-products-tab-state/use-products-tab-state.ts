"use client";
import { useQuery } from "@tanstack/react-query";
import type { AdminProject } from "@weeklyreport/shared";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { expectedUpdatedAtField } from "../../model/admin-form-inputs";
import { toAdminProjectInput, UnresolvedProjectLeadError } from "../../model/admin-types/admin";
import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import type { ProductFormData } from "../../model/admin-types/product-form";
import { useProductMutations } from "../../model/admin-types/products-tab-mutations";
import { closeWhenSettled } from "../../model/mutation-reasons/close-when-settled";
import {
  dialogActionsWithReset,
  useFreshAdminRecord,
} from "../entity-dialog/use-fresh-admin-record";
import { useProductOwnership } from "../products-tab/use-group-products";
import { useProductDeepLinkExpand } from "../products-tab/use-product-deep-link-expand";
import { useProductArchive, useProductEditDialog } from "./use-product-edit-dialog";
import { type ProductFilterOption, useProductFilters } from "./use-product-filters";

interface UseProductsTabStateArgs {
  readonly products: AdminProductView[];
  readonly users: AdminUserView[];
  readonly productFilter?: string | null | undefined;
}

// The picker offers active leads only, while getUserById reads the full user
// list so assignments to an already-deactivated lead still resolve to a name.
function useProductLeads(users: AdminUserView[]) {
  const leads = useMemo(() => users.filter((u) => u.role === "lead" && u.isActive), [users]);
  return {
    leads,
    getUserById: (id: string): AdminUserView | undefined => users.find((u) => u.id === id),
  };
}

function useProductExpansion(
  products: AdminProductView[],
  productFilter: string | null | undefined,
) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { markUserToggle } = useProductDeepLinkExpand({
    productFilter,
    products,
    setExpandedId,
  });
  return {
    expandedId,
    toggleExpand: (id: string) => {
      markUserToggle(id);
      setExpandedId((current) => (current === id ? null : id));
    },
  };
}

function useStageCountByProject(): {
  readonly counts: ReadonlyMap<string, number>;
  readonly countsError: boolean;
  readonly countsLoading: boolean;
} {
  const trpc = useTRPC();
  const stageCountsQuery = useQuery(trpc.admin.listStageAssignmentCounts.queryOptions());
  return {
    counts: useMemo(
      () =>
        new Map<string, number>((stageCountsQuery.data ?? []).map((r) => [r.projectId, r.count])),
      [stageCountsQuery.data],
    ),
    countsError: stageCountsQuery.isError,
    countsLoading: stageCountsQuery.isPending,
  };
}

// Save and restore write the same admin project payload; restore differs only
// by forcing `archived: false` on an existing row.
function productSaveActions({
  form,
  editingProduct,
  getUserById,
  saveProject,
  restoreProject,
  unresolvedLeadMessage,
}: {
  readonly form: ProductFormData;
  readonly editingProduct: AdminProductView | null;
  readonly getUserById: (id: string) => AdminUserView | undefined;
  readonly saveProject: (input: AdminProject) => void;
  readonly restoreProject: (input: AdminProject) => void;
  readonly unresolvedLeadMessage: string;
}) {
  // Only an unresolved lead is recoverable here — the draft may hold a stale
  // owner id after a users refresh. Anything else escapes to the caller.
  const write = (
    fields: { name: string; leadOwnerId: string; archived: boolean },
    existingId: string | undefined,
    expectedUpdatedAt: string | null | undefined,
    send: (input: AdminProject) => void,
  ) => {
    try {
      const input = toAdminProjectInput(
        { ...fields, leadName: getUserById(fields.leadOwnerId)?.name },
        existingId,
        expectedUpdatedAt,
      );
      send(input);
      return true;
    } catch (error) {
      if (!(error instanceof UnresolvedProjectLeadError)) throw error;
      toast.error(unresolvedLeadMessage);
      return false;
    }
  };

  return {
    handleSave: () =>
      write(
        {
          name: form.name,
          leadOwnerId: form.leadId,
          archived: editingProduct?.status === "archived",
        },
        editingProduct?.id,
        editingProduct?.updatedAt,
        saveProject,
      ),
    handleRestore: (product: AdminProductView) =>
      write(
        {
          name: product.name,
          leadOwnerId: product.leadOwnerId,
          archived: false,
        },
        product.id,
        product.updatedAt,
        restoreProject,
      ),
  };
}

interface ProductsTabState {
  leads: AdminUserView[];
  getUserById: (id: string) => AdminUserView | undefined;
  stageCountByProject: ReadonlyMap<string, number>;
  countsError: boolean;
  countsLoading: boolean;
  leadProductCount: number;
  retainedOwner: AdminUserView | undefined;
  canSave: boolean;
  isSaving: boolean;
  restoringId: string | undefined;
  saveFailure: string | undefined;
  recordChanged: boolean;
  reloadKey: number;
  showLatest: () => Promise<void>;
  isArchiving: boolean;
  archiveFailure: string | undefined;
  handleSave: () => void;
  handleRestore: (product: AdminProductView) => void;
  pendingArchive: AdminProductView | null;
  archiveTriggerRef: RefObject<HTMLElement | null>;
  openArchive: (product: AdminProductView, trigger?: HTMLButtonElement) => void;
  closeArchive: () => void;
  confirmArchive: () => void;
  expandedId: string | null;
  toggleExpand: (id: string) => void;
  localSearch: string;
  setLocalSearch: (next: string) => void;
  unassignedOnly: boolean;
  setUnassignedOnly: (next: boolean) => void;
  groupFilter: string;
  setGroupFilter: (next: string) => void;
  leadFilter: string;
  setLeadFilter: (next: string) => void;
  groupOptions: readonly ProductFilterOption[];
  leadOptions: readonly ProductFilterOption[];
  activeFilterCount: number;
  isFiltering: boolean;
  filterMatched: boolean;
  activeProducts: AdminProductView[];
  archivedProducts: AdminProductView[];
  owningGroupByProductId: ReadonlyMap<string, { readonly id: string; readonly name: string }>;
  ownershipLoading: boolean;
  ownershipError: boolean;
  showDialog: boolean;
  editingProduct: AdminProductView | null;
  form: ProductFormData;
  setForm: Dispatch<SetStateAction<ProductFormData>>;
  closeDialog: () => void;
  openAdd: () => void;
  openEdit: (product: AdminProductView) => void;
}

function retainedOwnerFor(
  leads: readonly AdminUserView[],
  getUserById: (id: string) => AdminUserView | undefined,
  editingProduct: AdminProductView | null,
): AdminUserView | undefined {
  const ownerId = editingProduct?.leadOwnerId;
  return ownerId !== undefined && !leads.some((lead) => lead.id === ownerId)
    ? getUserById(ownerId)
    : undefined;
}

// Advisory count of active products owned by the lead picked in the dialog.
// Counted from the FULL `products` prop — never the filtered list — so a name
// filter or deep-link search cannot undercount.
function useLeadProductCount(
  products: UseProductsTabStateArgs["products"],
  leadId: string,
): number {
  return useMemo(
    () => products.filter((p) => p.leadOwnerId === leadId && p.status === "active").length,
    [products, leadId],
  );
}

export function useProductsTabState({
  products,
  users,
  productFilter,
}: UseProductsTabStateArgs): ProductsTabState {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const { leads, getUserById } = useProductLeads(users);
  const expansion = useProductExpansion(products, productFilter);
  const dialog = useProductEditDialog();
  const { counts: stageCountByProject, countsError, countsLoading } = useStageCountByProject();
  const ownership = useProductOwnership(products);
  const filters = useProductFilters({
    products,
    users,
    owningGroupByProductId: ownership.owningGroupByProductId,
    stageCountByProject,
    countsError,
    productFilter,
  });
  const { saveProjectMut, deleteProjectMut, refusal } = useProductMutations(dialog.closeDialog);
  const archive = useProductArchive({
    archiveProduct: (product, close) =>
      deleteProjectMut.mutate(
        { projectId: product.id, ...expectedUpdatedAtField(product.updatedAt) },
        closeWhenSettled(close),
      ),
    resetArchive: deleteProjectMut.reset,
  });
  const showLatest = useFreshAdminRecord({
    select: (snapshot) => snapshot.products,
    recordId: dialog.editingProduct?.id,
    applyFresh: dialog.applyFreshProduct,
    resetSave: () => saveProjectMut.reset(),
  });
  const dialogActions = dialogActionsWithReset(dialog, () => saveProjectMut.reset());

  const leadProductCount = useLeadProductCount(products, dialog.form.leadId);

  // A product still owned by a deactivated lead keeps that owner as a retained
  // disabled option; active-only `leads` are the replacement choices.
  const retainedOwner = retainedOwnerFor(leads, getUserById, dialog.editingProduct);

  return {
    ...dialog,
    ...dialogActions,
    ...filters,
    ...expansion,
    ...archive,
    owningGroupByProductId: ownership.owningGroupByProductId,
    ownershipLoading: ownership.ownershipLoading,
    ownershipError: ownership.ownershipError,
    ...productSaveActions({
      form: dialog.form,
      editingProduct: dialog.editingProduct,
      getUserById,
      saveProject: saveProjectMut.mutate,
      // No form is open on restore, so the refusal goes to a notification.
      restoreProject: (input) =>
        saveProjectMut.mutate(input, {
          onError: refusal((err) => {
            toast.error(formatClientErrorMessage(t("products.toastSaveFailed"), err, locale));
          }),
        }),
      unresolvedLeadMessage: t("products.unresolvedLeadToast"),
    }),
    leads,
    getUserById,
    stageCountByProject,
    countsError,
    countsLoading,
    leadProductCount,
    retainedOwner,
    // leadOwnerId is a required uuid on the wire — an unselected owner must
    // not submit.
    canSave: dialog.form.name.trim().length > 0 && dialog.form.leadId !== "",
    isSaving: saveProjectMut.isPending,
    restoringId: saveProjectMut.isPending ? saveProjectMut.variables.id : undefined,
    saveFailure: mutationFailure(saveProjectMut.error, t("products.toastSaveFailed")),
    recordChanged: isRecordChangedError(saveProjectMut.error),
    showLatest,
    isArchiving: deleteProjectMut.isPending,
    archiveFailure: mutationFailure(deleteProjectMut.error, t("products.toastArchiveFailed")),
  };
}
