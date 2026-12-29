"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PlusIcon } from "../../../../../shared/ui/icons/action-icons";
import {
  TabCountParts,
  TabFilter,
  TabHeader,
  TabPrimaryButton,
  TabSearch,
} from "../../../../../shared/ui/tabs/tab-header";
import type {
  ProductArchiveScope,
  ProductFilterOption,
  ProductSortOrder,
} from "../../use-products-tab-state/use-product-filters";

interface UnassignedFilterProps {
  readonly unassignedOnly: boolean;
  readonly stagesLoading: boolean;
  readonly onChange: (next: boolean) => void;
}

function UnassignedFilter(props: UnassignedFilterProps) {
  const t = useTranslations("adminCore");
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <TabFilter
        value={props.unassignedOnly ? "unassigned" : "all"}
        onChange={(value) => {
          props.onChange(value === "unassigned");
        }}
        options={[
          { value: "all", label: t("products.filterAllUnassigned") },
          { value: "unassigned", label: t("products.filterUnassigned") },
        ]}
        testId="products-unassigned-filter"
        ariaLabel={t("products.filterUnassignedAria")}
        disabled={props.stagesLoading}
        ariaDescribedBy={props.stagesLoading ? "products-unassigned-filter-hint" : undefined}
      />
      {props.stagesLoading ? (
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

interface GroupFilterProps {
  readonly value: string;
  readonly options: readonly ProductFilterOption[];
  readonly onChange: (next: string) => void;
}

function GroupFilter({ value, options, onChange }: GroupFilterProps) {
  const t = useTranslations("adminCore");
  const selectOptions = [
    { value: "all", label: t("products.filterAllGroups") },
    ...options.map((group) => ({ value: group.id, label: group.name })),
  ];
  return (
    <TabFilter
      value={value}
      onChange={onChange}
      options={selectOptions}
      testId="products-group-filter"
      ariaLabel={t("products.filterGroupAria")}
    />
  );
}

interface LeadFilterProps {
  readonly value: string;
  readonly options: readonly ProductFilterOption[];
  readonly onChange: (next: string) => void;
}

function LeadFilter({ value, options, onChange }: LeadFilterProps) {
  const t = useTranslations("adminCore");
  const selectOptions = [
    { value: "all", label: t("products.filterAllLeads") },
    ...options.map((lead) => ({ value: lead.id, label: lead.name })),
  ];
  return (
    <TabFilter
      value={value}
      onChange={onChange}
      options={selectOptions}
      testId="products-lead-filter"
      ariaLabel={t("products.filterLeadAria")}
    />
  );
}

interface SortFilterProps {
  readonly value: ProductSortOrder;
  readonly onChange: (next: ProductSortOrder) => void;
}

// Orders the list by name or by the number of stages still waiting for an owner.
function SortFilter({ value, onChange }: SortFilterProps) {
  const t = useTranslations("adminCore");
  return (
    <TabFilter
      value={value}
      onChange={(next) => {
        onChange(next === "unassigned" ? "unassigned" : "name");
      }}
      options={[
        { value: "name", label: t("products.sortByName") },
        { value: "unassigned", label: t("products.sortByUnassigned") },
      ]}
      testId="products-sort"
      ariaLabel={t("products.sortAria")}
    />
  );
}

interface ArchiveScopeFilterProps {
  readonly value: ProductArchiveScope;
  readonly onChange: (next: ProductArchiveScope) => void;
}

// Products used to show the archive as a fixed list below
// the active ones; now they share the groups' address-backed archive filter.
function ArchiveScopeFilter({ value, onChange }: ArchiveScopeFilterProps) {
  const t = useTranslations("adminCore");
  const scopeOptions = [
    { value: "active", label: t("products.filterActive") },
    { value: "archived", label: t("products.filterArchived") },
    { value: "all", label: t("products.filterAll") },
  ] as const;
  return (
    <TabFilter
      value={value}
      onChange={(next) => {
        onChange(scopeOptions.find((option) => option.value === next)?.value ?? "active");
      }}
      options={scopeOptions}
      testId="products-archive-filter"
      ariaLabel={t("products.filterArchiveAria")}
    />
  );
}

interface ProductsTabCountProps {
  readonly activeCount: number;
  readonly archivedCount: number;
}

function ProductsTabCount({ activeCount, archivedCount }: ProductsTabCountProps) {
  const t = useTranslations("adminCore");
  return (
    <TabCountParts
      parts={[
        t("products.countActive", { activeCount }),
        t("products.countArchived", { archivedCount }),
      ]}
    />
  );
}

interface ProductsSearchProps {
  readonly value: string;
  readonly onChange: (next: string) => void;
}

function ProductsSearch({ value, onChange }: ProductsSearchProps) {
  const t = useTranslations("adminCore");
  return (
    <TabSearch
      value={value}
      onChange={onChange}
      placeholder={t("products.filterPlaceholder")}
      testId="products-local-search"
      ariaLabel={t("products.filterAria")}
    />
  );
}

interface ProductsAddButtonProps {
  readonly onAdd: () => void;
}

function ProductsAddButton({ onAdd }: ProductsAddButtonProps) {
  const t = useTranslations("adminCore");
  return (
    <TabPrimaryButton
      phoneLabel={t("shell.addShort")}
      label={t("products.add")}
      ariaLabel={t("products.addAria")}
      icon={<PlusIcon />}
      onClick={onAdd}
    />
  );
}

interface ProductsTabFiltersProps {
  readonly unassignedOnly: boolean;
  readonly stagesLoading: boolean;
  readonly onUnassignedOnlyChange: (next: boolean) => void;
  readonly groupFilter: string;
  readonly groupOptions: readonly ProductFilterOption[];
  readonly onGroupFilterChange: (next: string) => void;
  readonly leadFilter: string;
  readonly leadOptions: readonly ProductFilterOption[];
  readonly onLeadFilterChange: (next: string) => void;
  readonly sortOrder: ProductSortOrder;
  readonly onSortOrderChange: (next: ProductSortOrder) => void;
  readonly archiveScope: ProductArchiveScope;
  readonly onArchiveScopeChange: (next: ProductArchiveScope) => void;
}

function ProductsTabFilters(props: ProductsTabFiltersProps) {
  return (
    <>
      <UnassignedFilter
        unassignedOnly={props.unassignedOnly}
        stagesLoading={props.stagesLoading}
        onChange={props.onUnassignedOnlyChange}
      />
      <GroupFilter
        value={props.groupFilter}
        options={props.groupOptions}
        onChange={props.onGroupFilterChange}
      />
      <LeadFilter
        value={props.leadFilter}
        options={props.leadOptions}
        onChange={props.onLeadFilterChange}
      />
      <SortFilter value={props.sortOrder} onChange={props.onSortOrderChange} />
      <ArchiveScopeFilter value={props.archiveScope} onChange={props.onArchiveScopeChange} />
    </>
  );
}

export interface ProductsTabHeaderProps {
  readonly activeCount: number | undefined;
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
  readonly sortOrder: ProductSortOrder;
  readonly onSortOrderChange: (next: ProductSortOrder) => void;
  readonly archiveScope: ProductArchiveScope;
  readonly onArchiveScopeChange: (next: ProductArchiveScope) => void;
  readonly stagesLoading: boolean;
  readonly onAdd: () => void;
}

export function ProductsTabHeader(props: ProductsTabHeaderProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <TabHeader
      testId="products-tab-header"
      title={t("products.title")}
      description={t("products.description")}
      count={
        props.activeCount !== undefined ? (
          <ProductsTabCount activeCount={props.activeCount} archivedCount={props.archivedCount} />
        ) : undefined
      }
      filters={<ProductsTabFilters {...props} />}
      filtersActiveCount={props.filtersActiveCount}
      search={<ProductsSearch value={props.localSearch} onChange={props.onLocalSearchChange} />}
      actions={<ProductsAddButton onAdd={props.onAdd} />}
    />
  );
}
