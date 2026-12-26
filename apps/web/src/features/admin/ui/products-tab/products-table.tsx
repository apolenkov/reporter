"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import { RowActions } from "../../../../shared/ui/row-actions/row-actions";
import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import { ActiveProductRow } from "../active-product-row";
import { ResetCatalogFilters } from "../reset-catalog-filters";
import type { ProductArchiveScope } from "../use-products-tab-state/use-product-filters";
import type { OwningGroup } from "./use-group-products";

interface ProductsTableProps {
  readonly onReset?: (() => void) | undefined;
  readonly activeProducts: readonly AdminProductView[];
  readonly isFiltering: boolean;
  readonly archiveScope: ProductArchiveScope;
  /** The `?product=` link names an archived product, which the default scope would hide. */
  readonly deepLinkArchived: boolean;
  readonly archivedProducts: readonly AdminProductView[];
  readonly getUserById: (id: string) => AdminUserView | undefined;
  readonly stageCountByProject: ReadonlyMap<string, number>;
  readonly countsError: boolean;
  readonly countsLoading: boolean;
  readonly owningGroupByProductId: ReadonlyMap<string, OwningGroup>;
  readonly ownershipLoading: boolean;
  readonly ownershipError: boolean;
  readonly leads: readonly AdminUserView[];
  readonly expandedId: string | null;
  readonly onToggleExpand: (id: string) => void;
  readonly onEdit: (product: AdminProductView) => void;
  readonly onArchive: (product: AdminProductView, trigger?: HTMLButtonElement) => void;
  readonly onRestore: (product: AdminProductView) => void;
  readonly isArchiving: boolean;
  readonly isSaving: boolean;
  readonly restoringId: string | undefined;
  readonly onAdd: () => void;
}

interface ProductsTablePropsWrapper {
  readonly table: ProductsTableProps;
}

function ActiveProductList({ table }: ProductsTablePropsWrapper) {
  return table.activeProducts.map((product) => (
    <ActiveProductRow
      key={product.id}
      product={product}
      owner={table.getUserById(product.leadOwnerId)}
      groups={{
        group: table.owningGroupByProductId.get(product.id),
        isLoading: table.ownershipLoading,
        isError: table.ownershipError,
      }}
      assignedCount={table.stageCountByProject.get(product.id) ?? 0}
      countsError={table.countsError}
      countsLoading={table.countsLoading}
      isExpanded={table.expandedId === product.id}
      leads={table.leads}
      onToggleExpand={table.onToggleExpand}
      onEdit={table.onEdit}
      onArchive={table.onArchive}
      isArchiving={table.isArchiving}
    />
  ));
}

function FilteredProductsEmptyState({ table }: ProductsTablePropsWrapper) {
  const t = useTranslations("adminCore");
  return (
    <EmptyState
      title={table.isFiltering ? t("products.emptySearch") : t("products.empty")}
      action={table.onReset && <ResetCatalogFilters onReset={table.onReset} />}
    />
  );
}

function ProductsEmptyState({ table }: ProductsTablePropsWrapper) {
  const t = useTranslations("adminCore");
  if (table.activeProducts.length > 0) return null;
  if (table.archiveScope === "all" && table.archivedProducts.length > 0) return null;
  if (table.onReset || table.isFiltering) return <FilteredProductsEmptyState table={table} />;
  return (
    <SetupEmptyState
      title={t("products.empty")}
      needs={["groups", "users"]}
      addLabel={t("products.add")}
      onAdd={table.onAdd}
    />
  );
}

// The `?product=` deep link to an archived product outranks the default scope:
// showing that one row in the archive beats an empty active container.
function activeListVisible(props: Pick<ProductsTableProps, "archiveScope" | "deepLinkArchived">) {
  return (
    props.archiveScope !== "archived" &&
    !(props.deepLinkArchived && props.archiveScope === "active")
  );
}

export function ProductsTable(props: ProductsTableProps): JSX.Element {
  const t = useTranslations("adminCore");
  const activeVisible = activeListVisible(props);
  return (
    <>
      {/* An archive-only view has nothing for this container to hold, and an
          empty one would only pad the space between the sections. */}
      {activeVisible && (
        <div className="space-y-3" data-testid="products-table">
          {props.countsError && (
            <p className="text-compact text-[var(--color-destructive)]" role="alert">
              {t("products.countsError")}
            </p>
          )}
          <ActiveProductList table={props} />
          <ProductsEmptyState table={props} />
        </div>
      )}

      <ArchivedProductList {...props} />
    </>
  );
}

interface ArchivedProductListProps {
  readonly onReset?: (() => void) | undefined;
  readonly archivedProducts: readonly AdminProductView[];
  readonly archiveScope: ProductArchiveScope;
  readonly deepLinkArchived: boolean;
  readonly isFiltering: boolean;
  readonly onRestore: (product: AdminProductView) => void;
  readonly isSaving: boolean;
  readonly restoringId: string | undefined;
}

function ArchivedProductList(props: ArchivedProductListProps) {
  const t = useTranslations("adminCore");
  if (props.archiveScope === "active" && !props.deepLinkArchived) return null;
  if (props.archivedProducts.length === 0) {
    // With no active list above it the archive keeps its own empty state instead
    // of leaving the tab blank; under an active list one empty state is enough.
    return activeListVisible(props) ? null : (
      <ArchivedEmptyState isFiltering={props.isFiltering} onReset={props.onReset} />
    );
  }
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
        {t("products.archivedHeading", { count: props.archivedProducts.length })}
      </h3>
      {props.archivedProducts.map((product) => (
        <ArchivedProductRow
          key={product.id}
          product={product}
          onRestore={props.onRestore}
          isSaving={props.isSaving}
          restoringId={props.restoringId}
        />
      ))}
    </div>
  );
}

function ArchivedEmptyState({
  isFiltering,
  onReset,
}: Pick<ArchivedProductListProps, "isFiltering" | "onReset">) {
  const t = useTranslations("adminCore");
  return (
    <EmptyState
      title={isFiltering ? t("products.emptySearch") : t("products.archivedEmpty")}
      action={onReset && <ResetCatalogFilters onReset={onReset} />}
      data-testid="products-archived-empty"
    />
  );
}

interface ArchivedProductRowProps {
  readonly product: AdminProductView;
  readonly onRestore: (product: AdminProductView) => void;
  readonly isSaving: boolean;
  readonly restoringId: string | undefined;
}

function ArchivedProductRow(props: ArchivedProductRowProps) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3">
      <span className="min-w-0 break-words text-sm text-[var(--color-muted-foreground)]">
        {props.product.name}
      </span>
      <RowActions
        name={props.product.name}
        primaryAction={{
          label: common("actions.restoreFromArchive"),
          ariaLabel: t("products.restoreAria", { name: props.product.name }),
          variant: "outline",
          onClick: () => {
            props.onRestore(props.product);
          },
          disabled: props.isSaving && props.product.id !== props.restoringId,
          busy: props.product.id === props.restoringId,
          testId: `restore-product-${props.product.id}`,
        }}
      />
    </div>
  );
}
