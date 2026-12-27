"use client";

import type { JSX } from "react";

import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import { ProductFilterBanner } from "../jobs-tab/product-filter-banner";
import { useProductsTabState } from "../use-products-tab-state/use-products-tab-state";
import { ProductsTabDialogs } from "./products-tab-parts/products-tab-dialogs";
import { ProductsTabHeader } from "./products-tab-parts/products-tab-header";
import { ProductsTable } from "./products-table";

interface ProductsTabProps {
  readonly products: AdminProductView[];
  readonly users: AdminUserView[];
  readonly productFilter?: string | null | undefined;
}

type ProductsTabState = ReturnType<typeof useProductsTabState>;

interface ProductsTabContentProps {
  readonly state: ProductsTabState;
  readonly productFilter: string | null | undefined;
}

function ProductsTabContent({ state, productFilter }: ProductsTabContentProps) {
  return (
    <div className="space-y-4">
      <ProductsTabHeaderSlot state={state} />
      {productFilter && <ProductFilterBanner filterMatched={state.filterMatched} />}
      <ProductsTableSlot state={state} />
    </div>
  );
}

interface ProductsTabSlotProps {
  readonly state: ProductsTabState;
}

function ProductsTabHeaderSlot({ state }: ProductsTabSlotProps) {
  return (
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
      sortOrder={state.sortOrder}
      onSortOrderChange={state.setSortOrder}
      archiveScope={state.archiveScope}
      onArchiveScopeChange={state.setArchiveScope}
      stagesLoading={state.countsLoading}
      onAdd={state.openAdd}
    />
  );
}

function ProductsTableSlot({ state }: ProductsTabSlotProps) {
  return (
    <ProductsTable
      activeProducts={state.activeProducts}
      isFiltering={state.isFiltering}
      onReset={state.hasProducts ? state.resetFilters : undefined}
      archiveScope={state.archiveScope}
      deepLinkArchived={state.deepLinkArchived}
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
  );
}

export function ProductsTab({ products, users, productFilter }: ProductsTabProps): JSX.Element {
  const state = useProductsTabState({ products, users, productFilter });
  return (
    <>
      <ProductsTabContent state={state} productFilter={productFilter} />
      <ProductsTabDialogs state={state} />
    </>
  );
}
