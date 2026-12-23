"use client";

import { STAGE_NAMES } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { RotatingChevron } from "../../../shared/ui/report-shell/report-breadcrumb/rotating-chevron";
import type { AdminProductView, AdminUserView } from "../model/admin-types/admin-types";
import { ProductGroupChips, type ProductGroupsView } from "./jobs-tab/product-group-chips";
import { StageAssignmentEditor } from "./stage-assignments/stage-assignment-editor";

const PRODUCT_ROW_TOUCH_TARGET_CLASS =
  "max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)]";

interface ActiveProductRowProps {
  readonly product: AdminProductView;
  readonly owner: AdminUserView | undefined;
  readonly groups: ProductGroupsView;
  readonly assignedCount: number;
  readonly countsError: boolean;
  readonly isExpanded: boolean;
  readonly leads: readonly AdminUserView[];
  readonly onToggleExpand: (id: string) => void;
  readonly onEdit: (product: AdminProductView) => void;
  readonly onArchive: (product: AdminProductView) => void;
  readonly isArchiving: boolean;
}

export function ActiveProductRow({
  product,
  owner,
  groups,
  assignedCount,
  countsError,
  isExpanded,
  leads,
  onToggleExpand,
  onEdit,
  onArchive,
  isArchiving,
}: ActiveProductRowProps): JSX.Element {
  const toggleId = `admin-product-${product.id}-stage-assignments-toggle`;
  const panelId = `admin-product-${product.id}-stage-assignments-panel`;

  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] transition-shadow hover:shadow-sm">
      <div className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <ProductSummary
          product={product}
          owner={owner}
          groups={groups}
          isExpanded={isExpanded}
          onToggleExpand={onToggleExpand}
          toggleId={toggleId}
          panelId={panelId}
        />
        <ProductRowActions
          product={product}
          assignedCount={assignedCount}
          countsError={countsError}
          onEdit={onEdit}
          onArchive={onArchive}
          isArchiving={isArchiving}
        />
      </div>

      <StageAssignmentDrawer
        product={product}
        leads={leads}
        isExpanded={isExpanded}
        id={panelId}
        labelledBy={toggleId}
      />
    </div>
  );
}

function ProductSummary({
  product,
  owner,
  groups,
  isExpanded,
  onToggleExpand,
  toggleId,
  panelId,
}: {
  readonly product: AdminProductView;
  readonly owner: AdminUserView | undefined;
  readonly groups: ProductGroupsView;
  readonly isExpanded: boolean;
  readonly onToggleExpand: (id: string) => void;
  readonly toggleId: string;
  readonly panelId: string;
}) {
  const t = useTranslations("adminCore");
  return (
    <div className="flex min-w-0 items-center gap-3">
      <button
        id={toggleId}
        type="button"
        onClick={() => onToggleExpand(product.id)}
        className={`flex h-7 w-7 ${PRODUCT_ROW_TOUCH_TARGET_CLASS} items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-muted)]`}
        aria-label={
          isExpanded
            ? t("products.collapseStagesAria", { name: product.name })
            : t("products.expandStagesAria", { name: product.name })
        }
        aria-expanded={isExpanded}
        aria-controls={panelId}
      >
        <RotatingChevron expanded={isExpanded} />
      </button>
      <div className="min-w-0 flex-1">
        <div>
          <span className="break-words text-sm font-semibold text-[var(--color-foreground)]">
            {product.name}
          </span>
          <span className="ml-2 text-xs text-[var(--color-muted-foreground)]">
            {t("products.ownerLabel", { name: owner?.name ?? t("products.ownerUnknown") })}
          </span>
        </div>
        {/* read-only Groups chips showing which
            ReportingGroups own this product via the explicit
            GroupProduct edge. Editing lives in the Groups tab. */}
        <ProductGroupChips {...groups} />
      </div>
    </div>
  );
}

function ProductRowActions({
  product,
  assignedCount,
  countsError,
  onEdit,
  onArchive,
  isArchiving,
}: {
  readonly product: AdminProductView;
  readonly assignedCount: number;
  readonly countsError: boolean;
  readonly onEdit: (product: AdminProductView) => void;
  readonly onArchive: (product: AdminProductView) => void;
  readonly isArchiving: boolean;
}) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:gap-3">
      <span className="text-xs max-md:w-full text-[var(--color-muted-foreground)]">
        {countsError
          ? t("products.stagesUnavailable")
          : t("products.stagesCount", { assigned: assignedCount, total: STAGE_NAMES.length })}
      </span>
      <button
        type="button"
        onClick={() => onEdit(product)}
        className={`btn-press inline-flex min-h-[34px] ${PRODUCT_ROW_TOUCH_TARGET_CLASS} items-center rounded-[var(--radius-pill)] border border-[var(--card-surface-border)] bg-[var(--color-card)] px-3 text-compact font-semibold text-[var(--color-brand-accent)] transition-colors hover:border-[var(--color-border-accent-hover)] hover:bg-[var(--color-success)]`}
        aria-label={t("products.editAria", { name: product.name })}
      >
        {common("actions.edit")}
      </button>
      <button
        type="button"
        onClick={() => onArchive(product)}
        disabled={isArchiving}
        className={`btn-press inline-flex min-h-[34px] ${PRODUCT_ROW_TOUCH_TARGET_CLASS} items-center rounded-[var(--radius-pill)] border border-[var(--card-surface-border)] bg-[var(--color-card)] px-3 text-compact font-semibold text-[var(--color-muted-foreground)] transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--color-muted)] disabled:cursor-not-allowed disabled:opacity-50`}
        aria-label={t("products.archiveAria", { name: product.name })}
      >
        {t("products.archive")}
      </button>
    </div>
  );
}

function StageAssignmentDrawer({
  product,
  leads,
  isExpanded,
  id,
  labelledBy,
}: {
  readonly product: AdminProductView;
  readonly leads: readonly AdminUserView[];
  readonly isExpanded: boolean;
  readonly id: string;
  readonly labelledBy: string;
}) {
  return (
    <div
      id={id}
      role="region"
      aria-labelledby={labelledBy}
      aria-hidden={!isExpanded}
      className="grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none"
      style={{ gridTemplateRows: isExpanded ? "1fr" : "0fr" }}
    >
      <div className="min-h-0 overflow-hidden">
        <div className="border-t border-[var(--color-border)] px-4 pb-4">
          {isExpanded && (
            <StageAssignmentEditor
              projectId={product.id}
              projectName={product.name}
              leads={leads}
            />
          )}
        </div>
      </div>
    </div>
  );
}
