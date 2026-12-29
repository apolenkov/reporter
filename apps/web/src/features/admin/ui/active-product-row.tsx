"use client";

import { shortName, shortNameFromName } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { usePhone } from "../../../shared/hooks/viewport/use-phone";
import { WholeWords } from "../../../shared/ui/layout/whole-words";
import { RotatingChevron } from "../../../shared/ui/report-shell/report-breadcrumb/rotating-chevron";
import { RowActions } from "../../../shared/ui/row-actions/row-actions";
import type { AdminProductView, AdminUserView } from "../model/admin-types/admin-types";
import { ProductGroupChips, type ProductGroupsView } from "./jobs-tab/product-group-chips";
import { PhoneObject } from "./products-tab/products-tab-parts/catalog-phone";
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

export function ActiveProductRow(props: ActiveProductRowProps): JSX.Element {
  const phone = usePhone();
  const toggleId = `admin-product-${props.product.id}-stage-assignments-toggle`;
  const panelId = `admin-product-${props.product.id}-stage-assignments-panel`;

  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] transition-shadow hover:shadow-sm">
      {phone ? (
        <ProductPhoneRow {...props} toggleId={toggleId} panelId={panelId} />
      ) : (
        <div className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
          <ProductSummary {...props} toggleId={toggleId} panelId={panelId} />
          <StageNotice {...props} />
          <ProductRowActions {...props} />
        </div>
      )}

      <StageAssignmentDrawer {...props} id={panelId} labelledBy={toggleId} />
    </div>
  );
}

type StageCounts = Pick<ActiveProductRowProps, "assignedCount" | "countsError" | "countsLoading">;

function StageNotice({
  assignedCount,
  countsError,
  countsLoading,
}: StageCounts): JSX.Element | null {
  const t = useTranslations("adminCore");
  if (countsLoading) return null;
  return (
    <span
      data-testid={countsError ? undefined : "product-stage-count"}
      className="text-xs text-[var(--color-muted-foreground)]"
    >
      {countsError
        ? t("products.stagesUnavailable")
        : t("products.requiredCount", { count: assignedCount })}
    </span>
  );
}

interface StagesDisclosureProps {
  readonly product: AdminProductView;
  readonly isExpanded: boolean;
  readonly onToggleExpand: (id: string) => void;
  readonly toggleId: string;
  readonly panelId: string;
}

function ExpandStagesButton({
  product,
  isExpanded,
  onToggleExpand,
  toggleId,
  panelId,
}: StagesDisclosureProps) {
  const t = useTranslations("adminCore");
  return (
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
  );
}

type ProductSummaryProps = StagesDisclosureProps & Pick<ActiveProductRowProps, "owner" | "groups">;

function useOwnerName(product: AdminProductView, owner: AdminUserView | undefined): string {
  const t = useTranslations("adminCore");
  if (product.assignedLeads?.length) {
    const names = product.assignedLeads
      .map((lead) => shortNameFromName(lead.name) || t("products.ownerUnknown"))
      .join(", ");
    return t("products.assignedReporters", { names });
  }
  return owner ? shortName(owner) : t("products.ownerUnknown");
}

function ProductSummary(props: ProductSummaryProps) {
  const { product, owner, groups } = props;
  const ownerName = useOwnerName(product, owner);
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-2">
      <ExpandStagesButton {...props} />
      <div className="min-w-0 grow basis-32 space-y-2">
        <div data-slot="catalog-summary" className="space-y-1">
          <div className="break-words text-sm font-semibold text-[var(--color-foreground)]">
            <WholeWords text={product.name} />
          </div>
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-1 text-xs text-muted-foreground">
            <ProductGroupChips {...groups} />
            <span aria-hidden="true">·</span>
            <span>{ownerName}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

type ProductActionsProps = Pick<
  ActiveProductRowProps,
  "product" | "onEdit" | "onArchive" | "isArchiving"
>;

function archiveItem({ product, onArchive, isArchiving }: ProductActionsProps, label: string) {
  return {
    key: "archive",
    label,
    testId: `archive-product-${product.id}`,
    disabled: isArchiving,
    onSelect: (trigger?: HTMLButtonElement) => {
      onArchive(product, trigger);
    },
  };
}

function PhoneStages(props: StageCounts & { readonly expanded: boolean }) {
  const t = useTranslations("adminCore");
  if (props.countsError) return <span>{t("products.stagesUnavailable")}</span>;
  if (props.countsLoading) return null;
  return (
    <span data-testid="product-stage-count">
      {t(props.expanded ? "products.requiredCount" : "products.phoneCount", {
        count: props.assignedCount,
      })}
    </span>
  );
}

function ProductPhoneRow(
  props: ActiveProductRowProps & Pick<StagesDisclosureProps, "toggleId" | "panelId">,
) {
  const t = useTranslations("common");
  const { groups, owner, product, panelId, toggleId, isExpanded, onEdit, onToggleExpand } = props;
  const ownerName = useOwnerName(product, owner);
  const missingOwner = !owner && !product.assignedLeads?.length;
  return (
    <PhoneObject
      {...{ panelId, toggleId }}
      title={product.name}
      details={
        <>
          <ProductGroupChips {...groups} inline /> ·{" "}
          <span className="inline-block max-w-full">{ownerName}</span>
        </>
      }
      showDetails={groups.isError || groups.isLoading || missingOwner || props.countsLoading}
      notice={<PhoneStages {...props} expanded={isExpanded} />}
      expanded={isExpanded}
      toggle={() => {
        onToggleExpand(product.id);
      }}
      edit={() => {
        onEdit(product);
      }}
      archive={archiveItem(props, t("actions.archive"))}
    />
  );
}

function ProductRowActions(props: ProductActionsProps) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const { product, onEdit } = props;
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
        items={[archiveItem(props, common("actions.archive"))]}
      />
    </div>
  );
}

type StageDrawerProps = Pick<ActiveProductRowProps, "product" | "leads" | "isExpanded"> & {
  readonly id: string;
  readonly labelledBy: string;
};

function StageAssignmentDrawer({ product, leads, isExpanded, id, labelledBy }: StageDrawerProps) {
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
        <div className="border-t border-[var(--color-border)] px-3 pb-4 md:px-4">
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
