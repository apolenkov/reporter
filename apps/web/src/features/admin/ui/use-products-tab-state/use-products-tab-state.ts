"use client";
import { useQuery } from "@tanstack/react-query";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useId, useMemo, useState } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { useStaleReadRegistration } from "../../../../shared/ui/feedback/stale-data/stale-reads-registry";
import { expectedUpdatedAtField } from "../../model/admin-form-inputs";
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
import { productSaveActions } from "./product-save-actions";
import { useProductArchive, useProductEditDialog } from "./use-product-edit-dialog";
import {
  type ProductArchiveScope,
  type ProductFilterOption,
  type ProductSortOrder,
  useProductFilters,
} from "./use-product-filters";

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
  // A failed refresh keeps the loaded counts on screen; the panel's one stale
  // notice reports it instead. useId keeps each caller's report apart.
  const reportId = useId();
  useStaleReadRegistration(`admin.listStageAssignmentCounts${reportId}`, stageCountsQuery);
  return {
    counts: useMemo(
      () =>
        new Map<string, number>((stageCountsQuery.data ?? []).map((r) => [r.projectId, r.count])),
      [stageCountsQuery.data],
    ),
    // An error with data still on screen is stale, not failed: the rows keep
    // their stage notice and the panel notice offers the retry.
    countsError: stageCountsQuery.isError && stageCountsQuery.data === undefined,
    countsLoading: stageCountsQuery.isPending,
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
  duplicateName: boolean;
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
  sortOrder: ProductSortOrder;
  setSortOrder: (next: ProductSortOrder) => void;
  archiveScope: ProductArchiveScope;
  setArchiveScope: (next: ProductArchiveScope) => void;
  groupOptions: readonly ProductFilterOption[];
  leadOptions: readonly ProductFilterOption[];
  activeFilterCount: number;
  isFiltering: boolean;
  hasProducts: boolean;
  resetFilters: () => void;
  filterMatched: boolean;
  deepLinkArchived: boolean;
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
    () =>
      products.filter(
        (p) =>
          p.status === "active" &&
          leadId !== "" &&
          (p.leadOwnerId === leadId || p.assignedLeads?.some((lead) => lead.id === leadId)),
      ).length,
    [products, leadId],
  );
}

function useProductCatalog({ products, users, productFilter }: UseProductsTabStateArgs) {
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
  return {
    ...filters,
    hasProducts: products.length > 0,
    stageCountByProject,
    countsError,
    countsLoading,
    owningGroupByProductId: ownership.owningGroupByProductId,
    ownershipLoading: ownership.ownershipLoading,
    ownershipError: ownership.ownershipUnavailable,
  };
}

type ProductMutations = ReturnType<typeof useProductMutations>;

function useArchiveState(deleteProjectMut: ProductMutations["deleteProjectMut"]) {
  return useProductArchive({
    archiveProduct: (product, close) => {
      deleteProjectMut.mutate(
        { projectId: product.id, ...expectedUpdatedAtField(product.updatedAt) },
        closeWhenSettled(close),
      );
    },
    resetArchive: deleteProjectMut.reset,
  });
}

function useShowLatest(
  dialog: ReturnType<typeof useProductEditDialog>,
  saveProjectMut: ProductMutations["saveProjectMut"],
) {
  return useFreshAdminRecord({
    select: (snapshot) => snapshot.products,
    recordId: dialog.editingProduct?.id,
    applyFresh: dialog.applyFreshProduct,
    resetSave: () => {
      saveProjectMut.reset();
    },
  });
}

function useProductWrites(
  dialog: ReturnType<typeof useProductEditDialog>,
  getUserById: (id: string) => AdminUserView | undefined,
) {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const { saveProjectMut, deleteProjectMut, refusal } = useProductMutations(dialog.closeDialog);
  const archive = useArchiveState(deleteProjectMut);
  const showLatest = useShowLatest(dialog, saveProjectMut);
  // No form is open on restore, so the refusal goes to a notification.
  const onError = refusal((err) => {
    toast.error(formatClientErrorMessage(t("products.toastSaveFailed"), err, locale));
  });
  const saveActions = productSaveActions({
    form: dialog.form,
    editingProduct: dialog.editingProduct,
    getUserById,
    saveProject: saveProjectMut.mutate,
    restoreProject: (input) => {
      saveProjectMut.mutate(input, { onError });
    },
    unresolvedLeadMessage: t("products.unresolvedLeadToast"),
  });
  return { saveProjectMut, deleteProjectMut, archive, showLatest, saveActions };
}

function useWriteStatus({
  saveProjectMut,
  deleteProjectMut,
}: Pick<ProductMutations, "saveProjectMut" | "deleteProjectMut">) {
  const t = useTranslations("adminCore");
  return {
    isSaving: saveProjectMut.isPending,
    restoringId: saveProjectMut.isPending ? saveProjectMut.variables.id : undefined,
    saveFailure: mutationFailure(saveProjectMut.error, t("products.toastSaveFailed")),
    recordChanged: isRecordChangedError(saveProjectMut.error),
    isArchiving: deleteProjectMut.isPending,
    archiveFailure: mutationFailure(deleteProjectMut.error, t("products.toastArchiveFailed")),
  };
}

function hasMatchingProductName(
  products: AdminProductView[],
  dialog: ReturnType<typeof useProductEditDialog>,
): boolean {
  const name = dialog.form.name.trim().toLowerCase();
  return (
    name !== "" &&
    products.some(
      (row) => row.id !== dialog.editingProduct?.id && row.name.trim().toLowerCase() === name,
    )
  );
}

export function useProductsTabState(args: UseProductsTabStateArgs): ProductsTabState {
  const { leads, getUserById } = useProductLeads(args.users);
  const expansion = useProductExpansion(args.products, args.productFilter);
  const dialog = useProductEditDialog();
  const catalog = useProductCatalog(args);
  const writes = useProductWrites(dialog, getUserById);
  const dialogActions = dialogActionsWithReset(dialog, writes.saveProjectMut.reset);
  return {
    ...dialog,
    ...dialogActions,
    ...catalog,
    ...expansion,
    ...writes.archive,
    ...writes.saveActions,
    ...useWriteStatus(writes),
    showLatest: writes.showLatest,
    leads,
    getUserById,
    leadProductCount: useLeadProductCount(args.products, dialog.form.leadId),
    // A product still owned by a deactivated lead keeps that owner as a retained
    // disabled option; active-only `leads` are the replacement choices.
    retainedOwner: retainedOwnerFor(leads, getUserById, dialog.editingProduct),
    duplicateName: hasMatchingProductName(args.products, dialog),
    canSave:
      dialog.form.name.trim().length > 0 &&
      (dialog.form.leadId !== "" ||
        Boolean(dialog.editingProduct?.assignedLeads && dialog.editingProduct.updatedAt)),
  };
}
