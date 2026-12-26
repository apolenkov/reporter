"use client";

import { STAGE_NAMES } from "@weeklyreport/shared";
import { useMemo } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale } from "../../../../i18n/provider";
import {
  type UrlFilterField,
  type UrlFilters,
  useUrlFilters,
} from "../../../../shared/lib/navigation/use-url-filters";
import type { AdminProductView, AdminUserView } from "../../model/admin-types/admin-types";
import type { OwningGroup } from "../products-tab/use-group-products";

export interface ProductFilterOption {
  readonly id: string;
  readonly name: string;
}

interface UseProductFiltersArgs {
  readonly products: readonly AdminProductView[];
  readonly users: readonly AdminUserView[];
  readonly owningGroupByProductId: ReadonlyMap<string, OwningGroup>;
  readonly stageCountByProject: ReadonlyMap<string, number>;
  readonly countsError: boolean;
  readonly productFilter?: string | null | undefined;
}

export interface ProductFiltersState {
  readonly localSearch: string;
  readonly setLocalSearch: (next: string) => void;
  readonly unassignedOnly: boolean;
  readonly setUnassignedOnly: (next: boolean) => void;
  readonly groupFilter: string;
  readonly setGroupFilter: (next: string) => void;
  readonly leadFilter: string;
  readonly setLeadFilter: (next: string) => void;
  readonly sortOrder: ProductSortOrder;
  readonly setSortOrder: (next: ProductSortOrder) => void;
  readonly archiveScope: ProductArchiveScope;
  readonly setArchiveScope: (next: ProductArchiveScope) => void;
  readonly groupOptions: readonly ProductFilterOption[];
  readonly leadOptions: readonly ProductFilterOption[];
  readonly activeFilterCount: number;
  readonly isFiltering: boolean;
  readonly filterMatched: boolean;
  /** The `?product=` link names an archived product: its row must surface even in the active scope. */
  readonly deepLinkArchived: boolean;
  readonly activeProducts: AdminProductView[];
  readonly archivedProducts: AdminProductView[];
}

const UNASSIGNED_VALUES = ["all", "unassigned"] as const;

const PRODUCT_SORT_ORDERS = ["name", "unassigned"] as const;
export type ProductSortOrder = (typeof PRODUCT_SORT_ORDERS)[number];

// Products kept their archive as a permanent list below
// the active ones, unlike groups, which have an address-backed filter. The
// same active/archived/all scope now lives in the page URL here as well.
const PRODUCT_ARCHIVE_SCOPES = ["active", "archived", "all"] as const;
export type ProductArchiveScope = (typeof PRODUCT_ARCHIVE_SCOPES)[number];

function unassignedCount(product: AdminProductView, counts: ReadonlyMap<string, number>): number {
  return Math.max(0, STAGE_NAMES.length - (counts.get(product.id) ?? 0));
}

// "By name" is the reading order; "most unassigned" puts the products that
// still wait for stage owners on top, ties broken by name.
function compareForSort(
  order: ProductSortOrder,
  locale: AppLocale,
  counts: ReadonlyMap<string, number>,
): (a: AdminProductView, b: AdminProductView) => number {
  const byName = (a: AdminProductView, b: AdminProductView): number =>
    a.name.localeCompare(b.name, locale);
  if (order !== "unassigned") return byName;
  return (a, b) => unassignedCount(b, counts) - unassignedCount(a, counts) || byName(a, b);
}

function groupOptionsFromOwnership(
  ownership: ReadonlyMap<string, OwningGroup>,
): readonly ProductFilterOption[] {
  const unique = new Map<string, ProductFilterOption>();
  for (const group of ownership.values()) {
    if (!unique.has(group.id)) unique.set(group.id, { id: group.id, name: group.name });
  }
  return [...unique.values()];
}

function leadOptionsFromUsers(users: readonly AdminUserView[]): readonly ProductFilterOption[] {
  return users
    .filter((user) => user.role === "lead")
    .map((user) => ({ id: user.id, name: user.name }));
}

const STATIC_URL_FIELDS = [
  { name: "search", param: "productsSearch", fallback: "" },
  {
    name: "unassigned",
    param: "productsUnassigned",
    fallback: "all",
    allowedValues: UNASSIGNED_VALUES,
  },
  { name: "sort", param: "productsSort", fallback: "name", allowedValues: PRODUCT_SORT_ORDERS },
  {
    name: "archive",
    param: "productsArchive",
    fallback: "active",
    allowedValues: PRODUCT_ARCHIVE_SCOPES,
  },
] as const satisfies readonly UrlFilterField<"search" | "unassigned" | "sort" | "archive">[];

function productUrlFields(
  groupOptions: readonly ProductFilterOption[],
  leadOptions: readonly ProductFilterOption[],
): readonly UrlFilterField<"search" | "unassigned" | "group" | "lead" | "sort" | "archive">[] {
  const groupField: UrlFilterField<"group"> = {
    name: "group",
    param: "productsGroup",
    fallback: "all",
    allowedValues: ["all", ...groupOptions.map((option) => option.id)],
  };
  const leadField: UrlFilterField<"lead"> = {
    name: "lead",
    param: "productsLead",
    fallback: "all",
    allowedValues: ["all", ...leadOptions.map((option) => option.id)],
  };
  return [...STATIC_URL_FIELDS, groupField, leadField];
}

interface FilterCriteria {
  readonly needle: string;
  readonly unassignedOnly: boolean;
  readonly groupFilter: string;
  readonly leadFilter: string;
  readonly stageCountByProject: ReadonlyMap<string, number>;
  readonly owningGroupByProductId: ReadonlyMap<string, OwningGroup>;
  readonly countsError: boolean;
}

function isUnassigned(product: AdminProductView, criteria: FilterCriteria): boolean {
  if (criteria.countsError) return false;
  return (criteria.stageCountByProject.get(product.id) ?? 0) < STAGE_NAMES.length;
}

function matchesChoices(product: AdminProductView, criteria: FilterCriteria): boolean {
  if (criteria.leadFilter !== "all" && product.leadOwnerId !== criteria.leadFilter) return false;
  const group = criteria.owningGroupByProductId.get(product.id);
  return criteria.groupFilter === "all" || group?.id === criteria.groupFilter;
}

function matchesProduct(product: AdminProductView, criteria: FilterCriteria): boolean {
  if (criteria.needle !== "" && !product.name.toLowerCase().includes(criteria.needle)) {
    return false;
  }
  if (!matchesChoices(product, criteria)) return false;
  return !criteria.unassignedOnly || isUnassigned(product, criteria);
}

function filterProducts(
  products: readonly AdminProductView[],
  productFilter: string | null | undefined,
  criteria: FilterCriteria,
): AdminProductView[] {
  const scoped = productFilter
    ? products.filter((product) => product.id === productFilter)
    : products;
  return scoped.filter((product) => matchesProduct(product, criteria));
}

function hasActiveFilters(
  productFilter: string | null | undefined,
  criteria: FilterCriteria,
): boolean {
  const narrowed = Boolean(productFilter) || criteria.needle !== "" || criteria.unassignedOnly;
  return narrowed || criteria.groupFilter !== "all" || criteria.leadFilter !== "all";
}

type FilterUrl = UrlFilters<"search" | "unassigned" | "group" | "lead" | "sort" | "archive">;

function sortOrderOf(value: string): ProductSortOrder {
  return PRODUCT_SORT_ORDERS.find((order) => order === value) ?? "name";
}

function archiveScopeOf(value: string): ProductArchiveScope {
  return PRODUCT_ARCHIVE_SCOPES.find((scope) => scope === value) ?? "active";
}

function useFilterUrl(
  users: readonly AdminUserView[],
  owningGroupByProductId: ReadonlyMap<string, OwningGroup>,
) {
  const groupOptions = useMemo(
    () => groupOptionsFromOwnership(owningGroupByProductId),
    [owningGroupByProductId],
  );
  const leadOptions = useMemo(() => leadOptionsFromUsers(users), [users]);
  const url = useUrlFilters(productUrlFields(groupOptions, leadOptions));
  return { groupOptions, leadOptions, url };
}

interface AddressFilters {
  readonly search: string;
  readonly unassignedOnly: boolean;
  readonly groupFilter: string;
  readonly leadFilter: string;
  readonly sortOrder: ProductSortOrder;
  readonly archiveScope: ProductArchiveScope;
}

function useMatchedProducts(
  args: UseProductFiltersArgs,
  { search, unassignedOnly, groupFilter, leadFilter }: AddressFilters,
): AdminProductView[] {
  const { products, productFilter, stageCountByProject, owningGroupByProductId, countsError } =
    args;
  return useMemo(
    () =>
      filterProducts(products, productFilter, {
        needle: search.trim().toLowerCase(),
        unassignedOnly,
        groupFilter,
        leadFilter,
        stageCountByProject,
        owningGroupByProductId,
        countsError,
      }),
    [
      products,
      productFilter,
      search,
      unassignedOnly,
      groupFilter,
      leadFilter,
      stageCountByProject,
      owningGroupByProductId,
      countsError,
    ],
  );
}

// Applied after filtering: the visible set stays the same, only its reading
// order changes.
function useSortedProducts(
  matched: readonly AdminProductView[],
  sortOrder: ProductSortOrder,
  stageCountByProject: ReadonlyMap<string, number>,
): AdminProductView[] {
  const locale = useAppLocale();
  return useMemo(
    () => matched.toSorted(compareForSort(sortOrder, locale, stageCountByProject)),
    [matched, sortOrder, locale, stageCountByProject],
  );
}

function filterSetters(url: FilterUrl) {
  return {
    setLocalSearch: (next: string) => {
      url.setFilter("search", next);
    },
    setUnassignedOnly: (next: boolean) => {
      url.setFilter("unassigned", next ? "unassigned" : "all");
    },
    setGroupFilter: (next: string) => {
      url.setFilter("group", next);
    },
    setLeadFilter: (next: string) => {
      url.setFilter("lead", next);
    },
    setSortOrder: (next: ProductSortOrder) => {
      url.setFilter("sort", next);
    },
    setArchiveScope: (next: ProductArchiveScope) => {
      url.setFilter("archive", next);
    },
  };
}

function filterFlags(args: UseProductFiltersArgs, filters: AddressFilters) {
  const { products, productFilter } = args;
  const { unassignedOnly, groupFilter, leadFilter, archiveScope } = filters;
  const criteria = { ...args, ...filters, needle: filters.search.trim().toLowerCase() };
  return {
    activeFilterCount:
      Number(unassignedOnly) +
      Number(groupFilter !== "all") +
      Number(leadFilter !== "all") +
      // The default «Active» scope already hides archived products: it counts.
      Number(archiveScope !== "all"),
    isFiltering: hasActiveFilters(productFilter, criteria),
    filterMatched:
      Boolean(productFilter) && products.some((product) => product.id === productFilter),
    // A deep link to an archived product outranks the default scope: the banner
    // already promises that product, so the table has to show it.
    deepLinkArchived:
      Boolean(productFilter) &&
      products.some((product) => product.id === productFilter && product.status === "archived"),
  };
}

function addressFiltersOf(url: FilterUrl): AddressFilters {
  return {
    search: url.values.search,
    unassignedOnly: url.values.unassigned === "unassigned",
    groupFilter: url.values.group,
    leadFilter: url.values.lead,
    sortOrder: sortOrderOf(url.values.sort),
    archiveScope: archiveScopeOf(url.values.archive),
  };
}

export function useProductFilters(args: UseProductFiltersArgs): ProductFiltersState {
  const { groupOptions, leadOptions, url } = useFilterUrl(args.users, args.owningGroupByProductId);
  const filters = addressFiltersOf(url);
  const matchedProducts = useMatchedProducts(args, filters);
  const filteredProducts = useSortedProducts(
    matchedProducts,
    filters.sortOrder,
    args.stageCountByProject,
  );

  return {
    localSearch: filters.search,
    unassignedOnly: filters.unassignedOnly,
    groupFilter: filters.groupFilter,
    leadFilter: filters.leadFilter,
    sortOrder: filters.sortOrder,
    archiveScope: filters.archiveScope,
    ...filterSetters(url),
    groupOptions,
    leadOptions,
    ...filterFlags(args, filters),
    activeProducts: filteredProducts.filter((product) => product.status === "active"),
    archivedProducts: filteredProducts.filter((product) => product.status === "archived"),
  };
}
