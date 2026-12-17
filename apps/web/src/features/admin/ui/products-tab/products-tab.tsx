"use client";

import { Search } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { PlusIcon } from "../../../../shared/ui/icons/action-icons";
import { SearchInput } from "../../../../shared/ui/search/search-input";
import { FieldCaption, TabHeader, TabSearch } from "../../../../shared/ui/tabs/tab-header";
import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import type { ProductFormData } from "../../model/admin-types/product-form";
import { ProductEditDialog } from "../jobs-tab/product-edit-dialog";
import { ProductFilterBanner } from "../jobs-tab/product-filter-banner";
import { useProductsTabState } from "../use-products-tab-state/use-products-tab-state";
import { ProductsTable } from "./products-table";

interface ProductsTabProps {
  readonly products: AdminProductView[];
  readonly users: AdminUserView[];
  readonly productFilter?: string | null | undefined;
}

export function ProductsTab({ products, users, productFilter }: ProductsTabProps): JSX.Element {
  const state = useProductsTabState({ products, users, productFilter });

  return (
    <>
      <div className="space-y-4">
        <ProductsTabHeader
          activeCount={state.activeProducts.length}
          archivedCount={state.archivedProducts.length}
          localSearch={state.localSearch}
          onLocalSearchChange={state.setLocalSearch}
          onAdd={state.openAdd}
        />
        {productFilter && <ProductFilterBanner filterMatched={state.filterMatched} />}

        <ProductsTable
          activeProducts={state.activeProducts}
          isFiltering={state.isFiltering}
          archivedProducts={state.archivedProducts}
          getUserById={state.getUserById}
          stageCountByProject={state.stageCountByProject}
          countsError={state.countsError}
          leads={state.leads}
          expandedId={state.expandedId}
          onToggleExpand={state.toggleExpand}
          onEdit={state.openEdit}
          onArchive={state.setPendingArchive}
          onRestore={state.handleRestore}
          isArchiving={state.isArchiving}
          isSaving={state.isSaving}
        />
      </div>

      <ProductsTabDialogs {...state} />
    </>
  );
}

interface ProductsTabDialogsProps {
  readonly showDialog: boolean;
  readonly editingProduct: AdminProductView | null;
  readonly form: ProductFormData;
  readonly setForm: (form: ProductFormData) => void;
  readonly leads: readonly AdminUserView[];
  readonly retainedOwner: AdminUserView | undefined;
  readonly leadProductCount: number;
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly handleSave: () => void;
  readonly closeDialog: () => void;
  readonly pendingArchive: AdminProductView | null;
  readonly setPendingArchive: (product: AdminProductView | null) => void;
  readonly confirmArchive: () => void;
}

function ProductsTabDialogs({
  showDialog,
  editingProduct,
  form,
  setForm,
  leads,
  retainedOwner,
  leadProductCount,
  canSave,
  isSaving,
  handleSave,
  closeDialog,
  pendingArchive,
  setPendingArchive,
  confirmArchive,
}: ProductsTabDialogsProps) {
  const t = useTranslations("adminCore");
  return (
    <>
      {showDialog && (
        <ProductEditDialog
          editingProduct={editingProduct}
          form={form}
          onFormChange={setForm}
          leads={leads}
          retainedOwner={retainedOwner}
          leadProductCount={leadProductCount}
          canSave={canSave}
          isSaving={isSaving}
          onSave={handleSave}
          onClose={closeDialog}
        />
      )}

      <ConfirmDeleteDialog
        open={pendingArchive !== null}
        title={t("products.archiveTitle")}
        preview={pendingArchive?.name ?? ""}
        subtitle={t("products.archiveSubtitle")}
        consequence={t("products.archiveConsequence")}
        confirmLabel={t("products.archive")}
        reversible
        onConfirm={confirmArchive}
        onCancel={() => setPendingArchive(null)}
      />
    </>
  );
}

interface ProductsTabHeaderProps {
  readonly activeCount: number;
  readonly archivedCount: number;
  readonly localSearch: string;
  readonly onLocalSearchChange: (next: string) => void;
  readonly onAdd: () => void;
}

function ProductsTabHeader({
  activeCount,
  archivedCount,
  localSearch,
  onLocalSearchChange,
  onAdd,
}: ProductsTabHeaderProps) {
  const t = useTranslations("adminCore");
  return (
    <TabHeader
      title={t("products.title")}
      description={t("products.description")}
      count={t("products.count", { activeCount, archivedCount })}
      search={
        <>
          <TabSearch
            value={localSearch}
            onChange={onLocalSearchChange}
            label={t("products.filterLabel")}
            placeholder={t("products.filterPlaceholder")}
            testId="products-local-search"
          />
          <div className="flex flex-col gap-1 sm:w-72">
            <FieldCaption>{t("products.searchReportsLabel")}</FieldCaption>
            <div className="relative">
              <SearchInput
                scope="all"
                placeholder={t("products.searchReportsPlaceholder")}
                className="[&_input]:pl-9"
              />
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute z-10 left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
              />
            </div>
          </div>
        </>
      }
      actions={
        <button
          type="button"
          onClick={onAdd}
          className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-5 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)]"
          aria-label={t("products.addAria")}
        >
          <PlusIcon />
          {t("products.add")}
        </button>
      }
    />
  );
}
