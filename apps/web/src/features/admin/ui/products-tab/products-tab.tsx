"use client";

import type { JSX, RefObject } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { PlusIcon } from "../../../../shared/ui/icons/action-icons";
import {
  TabCountParts,
  TabFilter,
  TabHeader,
  TabPrimaryButton,
  TabSearch,
} from "../../../../shared/ui/tabs/tab-header";
import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import type { ProductFormData } from "../../model/admin-types/product-form";
import { ProductEditDialog } from "../jobs-tab/product-edit-dialog";
import { ProductFilterBanner } from "../jobs-tab/product-filter-banner";
import type { ProductFilterOption } from "../use-products-tab-state/use-product-filters";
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
          filtersActiveCount={state.activeFilterCount}
          unassignedOnly={state.unassignedOnly}
          onUnassignedOnlyChange={state.setUnassignedOnly}
          groupFilter={state.groupFilter}
          groupOptions={state.groupOptions}
          onGroupFilterChange={state.setGroupFilter}
          leadFilter={state.leadFilter}
          leadOptions={state.leadOptions}
          onLeadFilterChange={state.setLeadFilter}
          stagesLoading={state.countsLoading}
          onAdd={state.openAdd}
        />
        {productFilter && <ProductFilterBanner filterMatched={state.filterMatched} />}

        <ProductsTable
          activeProducts={state.activeProducts}
          isFiltering={state.isFiltering}
          onAdd={state.openAdd}
          archivedProducts={state.archivedProducts}
          getUserById={state.getUserById}
          stageCountByProject={state.stageCountByProject}
          countsError={state.countsError}
          countsLoading={state.countsLoading}
          owningGroupByProductId={state.owningGroupByProductId}
          ownershipLoading={state.ownershipLoading}
          ownershipError={state.ownershipError}
          leads={state.leads}
          expandedId={state.expandedId}
          onToggleExpand={state.toggleExpand}
          onEdit={state.openEdit}
          onArchive={state.openArchive}
          onRestore={state.handleRestore}
          isArchiving={state.isArchiving}
          isSaving={state.isSaving}
          restoringId={state.restoringId}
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
  readonly saveFailure: string | undefined;
  readonly recordChanged: boolean;
  readonly reloadKey: number;
  readonly showLatest: () => Promise<void>;
  readonly handleSave: () => void;
  readonly closeDialog: () => void;
  readonly pendingArchive: AdminProductView | null;
  readonly archiveTriggerRef: RefObject<HTMLElement | null>;
  readonly closeArchive: () => void;
  readonly confirmArchive: () => void;
  readonly isArchiving: boolean;
  readonly archiveFailure: string | undefined;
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
  saveFailure,
  recordChanged,
  reloadKey,
  showLatest,
  handleSave,
  closeDialog,
  pendingArchive,
  archiveTriggerRef,
  closeArchive,
  confirmArchive,
  isArchiving,
  archiveFailure,
}: ProductsTabDialogsProps) {
  const t = useTranslations("adminCore");
  return (
    <>
      {showDialog && (
        <ProductEditDialog
          key={reloadKey}
          editingProduct={editingProduct}
          form={form}
          onFormChange={setForm}
          leads={leads}
          retainedOwner={retainedOwner}
          leadProductCount={leadProductCount}
          canSave={canSave}
          isSaving={isSaving}
          failure={saveFailure}
          recordChanged={recordChanged}
          onShowLatest={showLatest}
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
        pendingLabel={t("products.archiving")}
        isPending={isArchiving}
        failure={archiveFailure}
        tone="primary"
        reversible
        triggerRef={archiveTriggerRef}
        onConfirm={confirmArchive}
        onCancel={closeArchive}
      />
    </>
  );
}

function UnassignedFilter({
  unassignedOnly,
  stagesLoading,
  onChange,
}: {
  readonly unassignedOnly: boolean;
  readonly stagesLoading: boolean;
  readonly onChange: (next: boolean) => void;
}) {
  const t = useTranslations("adminCore");
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <TabFilter
        value={unassignedOnly ? "unassigned" : "all"}
        onChange={(value) => onChange(value === "unassigned")}
        options={[
          { value: "all", label: t("products.filterAllUnassigned") },
          { value: "unassigned", label: t("products.filterUnassigned") },
        ]}
        testId="products-unassigned-filter"
        ariaLabel={t("products.filterUnassignedAria")}
        disabled={stagesLoading}
        ariaDescribedBy={stagesLoading ? "products-unassigned-filter-hint" : undefined}
      />
      {stagesLoading ? (
        <span
          id="products-unassigned-filter-hint"
          className="text-compact text-[var(--color-muted-foreground)]"
        >
          {t("products.filterUnassignedLoading")}
        </span>
      ) : null}
    </div>
  );
}

interface ProductsTabHeaderProps {
  readonly activeCount: number;
  readonly archivedCount: number;
  readonly localSearch: string;
  readonly onLocalSearchChange: (next: string) => void;
  readonly filtersActiveCount: number;
  readonly unassignedOnly: boolean;
  readonly onUnassignedOnlyChange: (next: boolean) => void;
  readonly groupFilter: string;
  readonly groupOptions: readonly ProductFilterOption[];
  readonly onGroupFilterChange: (next: string) => void;
  readonly leadFilter: string;
  readonly leadOptions: readonly ProductFilterOption[];
  readonly onLeadFilterChange: (next: string) => void;
  readonly stagesLoading: boolean;
  readonly onAdd: () => void;
}

function ProductsTabHeader(props: ProductsTabHeaderProps) {
  const t = useTranslations("adminCore");
  const { groupFilter, groupOptions, leadFilter, leadOptions, unassignedOnly } = props;
  const groupSelectOptions = [
    { value: "all", label: t("products.filterAllGroups") },
    ...groupOptions.map((group) => ({ value: group.id, label: group.name })),
  ];
  const leadSelectOptions = [
    { value: "all", label: t("products.filterAllLeads") },
    ...leadOptions.map((lead) => ({ value: lead.id, label: lead.name })),
  ];

  return (
    <TabHeader
      title={t("products.title")}
      description={t("products.description")}
      count={
        <TabCountParts
          parts={[
            t("products.countActive", { activeCount: props.activeCount }),
            t("products.countArchived", { archivedCount: props.archivedCount }),
          ]}
        />
      }
      filters={
        <>
          <UnassignedFilter
            unassignedOnly={unassignedOnly}
            stagesLoading={props.stagesLoading}
            onChange={props.onUnassignedOnlyChange}
          />
          <TabFilter
            value={groupFilter}
            onChange={props.onGroupFilterChange}
            options={groupSelectOptions}
            testId="products-group-filter"
            ariaLabel={t("products.filterGroupAria")}
          />
          <TabFilter
            value={leadFilter}
            onChange={props.onLeadFilterChange}
            options={leadSelectOptions}
            testId="products-lead-filter"
            ariaLabel={t("products.filterLeadAria")}
          />
        </>
      }
      filtersActiveCount={props.filtersActiveCount}
      search={
        <TabSearch
          value={props.localSearch}
          onChange={props.onLocalSearchChange}
          placeholder={t("products.filterPlaceholder")}
          testId="products-local-search"
          ariaLabel={t("products.filterAria")}
        />
      }
      actions={
        <TabPrimaryButton
          label={t("products.add")}
          ariaLabel={t("products.addAria")}
          icon={<PlusIcon />}
          onClick={props.onAdd}
        />
      }
    />
  );
}
