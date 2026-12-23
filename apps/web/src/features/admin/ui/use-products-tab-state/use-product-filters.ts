"use client";

import { STAGE_NAMES } from "@weeklyreport/shared";
import { useMemo } from "react";

import {
  type UrlFilterField,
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
  readonly groupOptions: readonly ProductFilterOption[];
  readonly leadOptions: readonly ProductFilterOption[];
  readonly activeFilterCount: number;
  readonly isFiltering: boolean;
  readonly filterMatched: boolean;
  readonly activeProducts: AdminProductView[];
  readonly archivedProducts: AdminProductView[];
}

const UNASSIGNED_VALUES = ["all", "unassigned"] as const;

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

function productUrlFields(
  groupOptions: readonly ProductFilterOption[],
  leadOptions: readonly ProductFilterOption[],
): readonly UrlFilterField<"search" | "unassigned" | "group" | "lead">[] {
  return [
    { name: "search", param: "productsSearch", fallback: "" },
    {
      name: "unassigned",
      param: "productsUnassigned",
      fallback: "all",
      allowedValues: UNASSIGNED_VALUES,
    },
    {
      name: "group",
      param: "productsGroup",
      fallback: "all",
      allowedValues: ["all", ...groupOptions.map((option) => option.id)],
    },
    {
      name: "lead",
      param: "productsLead",
      fallback: "all",
      allowedValues: ["all", ...leadOptions.map((option) => option.id)],
    },
  ];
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

function matchesProduct(product: AdminProductView, criteria: FilterCriteria): boolean {
  if (criteria.needle !== "" && !product.name.toLowerCase().includes(criteria.needle)) {
    return false;
  }
  if (criteria.leadFilter !== "all" && product.leadOwnerId !== criteria.leadFilter) return false;
  const group = criteria.owningGroupByProductId.get(product.id);
  if (criteria.groupFilter !== "all" && group?.id !== criteria.groupFilter) return false;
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
  return (
    Boolean(productFilter) ||
    criteria.needle !== "" ||
    criteria.unassignedOnly ||
    criteria.groupFilter !== "all" ||
    criteria.leadFilter !== "all"
  );
}

export function useProductFilters({
  products,
  users,
  owningGroupByProductId,
  stageCountByProject,
  countsError,
  productFilter,
}: UseProductFiltersArgs): ProductFiltersState {
  const groupOptions = useMemo(
    () => groupOptionsFromOwnership(owningGroupByProductId),
    [owningGroupByProductId],
  );
  const leadOptions = useMemo(() => leadOptionsFromUsers(users), [users]);
  const url = useUrlFilters(productUrlFields(groupOptions, leadOptions));
  const localSearch = url.values.search;
  const unassignedOnly = url.values.unassigned === "unassigned";
  const groupFilter = url.values.group;
  const leadFilter = url.values.lead;
  const filteredProducts = useMemo(
    () =>
      filterProducts(products, productFilter, {
        needle: localSearch.trim().toLowerCase(),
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
      localSearch,
      unassignedOnly,
      groupFilter,
      leadFilter,
      stageCountByProject,
      owningGroupByProductId,
      countsError,
    ],
  );

  return {
    localSearch,
    setLocalSearch: (next) => {
      url.setFilter("search", next);
    },
    unassignedOnly,
    setUnassignedOnly: (next) => {
      url.setFilter("unassigned", next ? "unassigned" : "all");
    },
    groupFilter,
    setGroupFilter: (next) => {
      url.setFilter("group", next);
    },
    leadFilter,
    setLeadFilter: (next) => {
      url.setFilter("lead", next);
    },
    groupOptions,
    leadOptions,
    activeFilterCount:
      Number(unassignedOnly) + Number(groupFilter !== "all") + Number(leadFilter !== "all"),
    isFiltering: hasActiveFilters(productFilter, {
      needle: localSearch.trim().toLowerCase(),
      unassignedOnly,
      groupFilter,
      leadFilter,
      stageCountByProject,
      owningGroupByProductId,
      countsError,
    }),
    filterMatched:
      Boolean(productFilter) && products.some((product) => product.id === productFilter),
    activeProducts: filteredProducts.filter((product) => product.status === "active"),
    archivedProducts: filteredProducts.filter((product) => product.status === "archived"),
  };
}
