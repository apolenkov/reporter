"use client";

import { STAGE_NAMES } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { RotatingChevron } from "../../../shared/ui/report-shell/report-breadcrumb/rotating-chevron";
import { RowActions } from "../../../shared/ui/row-actions/row-actions";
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
  readonly countsLoading: boolean;
  readonly isExpanded: boolean;
  readonly leads: readonly AdminUserView[];
  readonly onToggleExpand: (id: string) => void;
  readonly onEdit: (product: AdminProductView) => void;
  readonly onArchive: (product: AdminProductView, trigger?: HTMLButtonElement) => void;
  readonly isArchiving: boolean;
}

export function ActiveProductRow({
  product,
  owner,
  groups,
  assignedCount,
  countsError,
  countsLoading,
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
          assignedCount={assignedCount}
          countsError={countsError}
          countsLoading={countsLoading}
          isExpanded={isExpanded}
          onToggleExpand={onToggleExpand}
          toggleId={toggleId}
          panelId={panelId}
        />
        <ProductRowActions
          product={product}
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

function StageNotice({
  assignedCount,
  countsError,
  countsLoading,
}: {
  readonly assignedCount: number;
  readonly countsError: boolean;
  readonly countsLoading: boolean;
}): JSX.Element | null {
  const t = useTranslations("adminCore");
  if (countsLoading) return null;
  if (countsError) {
    return (
      <span className="text-xs text-[var(--color-muted-foreground)]">
        {t("products.stagesUnavailable")}
      </span>
    );
  }
  const unassigned = Math.max(0, STAGE_NAMES.length - assignedCount);
  if (unassigned === 0) {
    return (
      <span className="text-xs text-[var(--color-muted-foreground)]">
        {t("products.stagesAllAssigned")}
      </span>
    );
  }
  return (
    <Badge tone="atRisk" className="w-fit px-2" data-testid="product-stages-unassigned">
      {t("products.stagesUnassigned", { count: unassigned })}
    </Badge>
  );
}

function ProductSummary({
  product,
  owner,
  groups,
  assignedCount,
  countsError,
  countsLoading,
  isExpanded,
  onToggleExpand,
  toggleId,
  panelId,
}: {
  readonly product: AdminProductView;
  readonly owner: AdminUserView | undefined;
  readonly groups: ProductGroupsView;
  readonly assignedCount: number;
  readonly countsError: boolean;
  readonly countsLoading: boolean;
  readonly isExpanded: boolean;
  readonly onToggleExpand: (id: string) => void;
  readonly toggleId: string;
  readonly panelId: string;
}) {
  const t = useTranslations("adminCore");
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-1">
      <Button
        variant="bare"
        id={toggleId}
        type="button"
        onClick={() => {
          onToggleExpand(product.id);
        }}
        className={`flex h-7 w-7 ${PRODUCT_ROW_TOUCH_TARGET_CLASS} shrink-0 items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-muted)]`}
        aria-label={
          isExpanded
            ? t("products.collapseStagesAria", { name: product.name })
            : t("products.expandStagesAria", { name: product.name })
        }
        aria-expanded={isExpanded}
        aria-controls={panelId}
      >
        <RotatingChevron expanded={isExpanded} />
      </Button>
      <div className="min-w-0 grow basis-40 space-y-1">
        <div className="break-words hyphens-auto text-sm font-semibold text-[var(--color-foreground)]">
          {product.name}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 break-words hyphens-auto text-xs text-[var(--color-muted-foreground)]">
            {t("products.ownerLabel", { name: owner?.name ?? t("products.ownerUnknown") })}
          </span>
          <StageNotice
            assignedCount={assignedCount}
            countsError={countsError}
            countsLoading={countsLoading}
          />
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
  onEdit,
  onArchive,
  isArchiving,
}: {
  readonly product: AdminProductView;
  readonly onEdit: (product: AdminProductView) => void;
  readonly onArchive: (product: AdminProductView, trigger?: HTMLButtonElement) => void;
  readonly isArchiving: boolean;
}) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  return (
    <div className="md:shrink-0">
      <RowActions
        name={product.name}
        menuTestId={`product-row-menu-${product.id}`}
        edit={{
          ariaLabel: t("products.editAria", { name: product.name }),
          onClick: () => {
            onEdit(product);
          },
        }}
        items={[
          {
            key: "archive",
            label: common("actions.archive"),
            testId: `archive-product-${product.id}`,
            disabled: isArchiving,
            onSelect: (trigger) => {
              onArchive(product, trigger);
            },
          },
        ]}
      />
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
