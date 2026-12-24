"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import { RowActions } from "../../../../shared/ui/row-actions/row-actions";
import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import { ActiveProductRow } from "../active-product-row";
import type { OwningGroup } from "./use-group-products";

interface ProductsTableProps {
  readonly activeProducts: readonly AdminProductView[];
  readonly isFiltering: boolean;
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

export function ProductsTable({
  activeProducts,
  isFiltering,
  archivedProducts,
  getUserById,
  stageCountByProject,
  countsError,
  countsLoading,
  owningGroupByProductId,
  ownershipLoading,
  ownershipError,
  leads,
  expandedId,
  onToggleExpand,
  onEdit,
  onArchive,
  onRestore,
  isArchiving,
  isSaving,
  restoringId,
  onAdd,
}: ProductsTableProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <>
      <div className="space-y-3" data-testid="products-table">
        {countsError && (
          <p className="text-compact text-[var(--color-destructive)]" role="alert">
            {t("products.countsError")}
          </p>
        )}
        {activeProducts.map((product) => (
          <ActiveProductRow
            key={product.id}
            product={product}
            owner={getUserById(product.leadOwnerId)}
            groups={{
              group: owningGroupByProductId.get(product.id),
              isLoading: ownershipLoading,
              isError: ownershipError,
            }}
            assignedCount={stageCountByProject.get(product.id) ?? 0}
            countsError={countsError}
            countsLoading={countsLoading}
            isExpanded={expandedId === product.id}
            leads={leads}
            onToggleExpand={onToggleExpand}
            onEdit={onEdit}
            onArchive={onArchive}
            isArchiving={isArchiving}
          />
        ))}
        {activeProducts.length === 0 &&
          (isFiltering ? (
            <EmptyState title={t("products.emptySearch")} />
          ) : (
            <SetupEmptyState
              title={t("products.empty")}
              needs={["groups", "users"]}
              addLabel={t("products.add")}
              onAdd={onAdd}
            />
          ))}
      </div>

      <ArchivedProductList
        archivedProducts={archivedProducts}
        onRestore={onRestore}
        isSaving={isSaving}
        restoringId={restoringId}
      />
    </>
  );
}

function ArchivedProductList({
  archivedProducts,
  onRestore,
  isSaving,
  restoringId,
}: {
  readonly archivedProducts: readonly AdminProductView[];
  readonly onRestore: (product: AdminProductView) => void;
  readonly isSaving: boolean;
  readonly restoringId: string | undefined;
}) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  if (archivedProducts.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
        {t("products.archivedHeading", { count: archivedProducts.length })}
      </h3>
      {archivedProducts.map((product) => (
        <div
          key={product.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3"
        >
          <span className="min-w-0 break-words text-sm text-[var(--color-muted-foreground)]">
            {product.name}
          </span>
          <RowActions
            name={product.name}
            primaryAction={{
              label: common("actions.restoreFromArchive"),
              ariaLabel: t("products.restoreAria", { name: product.name }),
              variant: "outline",
              onClick: () => onRestore(product),
              disabled: isSaving && product.id !== restoringId,
              busy: product.id === restoringId,
              testId: `restore-product-${product.id}`,
            }}
          />
        </div>
      ))}
    </div>
  );
}
