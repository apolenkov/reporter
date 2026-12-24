"use client";

import { useQuery } from "@tanstack/react-query";
import { useId, useMemo } from "react";

import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { useStaleReadRegistration } from "../../../../shared/ui/feedback/stale-data/stale-reads-registry";
import type { AdminProductView } from "../../model/admin-types/admin-types";

export interface OwningGroup {
  readonly id: string;
  readonly name: string;
}

interface GroupProductsArgs {
  readonly groupId: string;
  readonly products: readonly AdminProductView[];
}

// Single batched ownership read for every active product, replacing the
// per-product listProductGroups fan-out (shared by the Groups and Products tabs). Skipped when there are no active
// products (the empty-list branch renders instead).
interface ProductOwnership {
  readonly owningGroupByProductId: Map<string, OwningGroup>;
  readonly ownershipLoading: boolean;
  readonly ownershipError: boolean;
  readonly ownershipUnavailable: boolean;
}

export function useProductOwnership(activeProducts: readonly AdminProductView[]): ProductOwnership {
  const trpc = useTRPC();
  const productIds = useMemo(() => activeProducts.map((product) => product.id), [activeProducts]);
  const ownershipQuery = useQuery({
    ...trpc.admin.listProductGroupOwnership.queryOptions({ productIds }),
    enabled: productIds.length > 0,
  });
  // A failed refresh stays on the panel notice, not on the chips; useId keeps reports apart.
  const reportId = useId();
  useStaleReadRegistration(`admin.productGroupOwnership${reportId}`, ownershipQuery);
  const owningGroupByProductId = useMemo(
    () =>
      new Map(
        (ownershipQuery.data ?? []).flatMap((entry) =>
          entry.group ? [[entry.productId, entry.group] as const] : [],
        ),
      ),
    [ownershipQuery.data],
  );
  return {
    owningGroupByProductId,
    ownershipLoading: ownershipQuery.isLoading,
    ownershipError: ownershipQuery.isError,
    // An error with data still on screen is stale, not failed: the chips keep
    // the loaded group and the panel notice offers the retry. The group editor
    // changes assignments, so it keeps the strict flag above.
    ownershipUnavailable: ownershipQuery.isError && ownershipQuery.data === undefined,
  };
}

interface GroupProductsState {
  readonly attachedLoading: boolean;
  readonly attachedError: boolean;
  readonly visibleProducts: AdminProductView[];
  readonly attachedIds: Set<string>;
  readonly owningGroupByProductId: Map<string, OwningGroup>;
  readonly ownershipLoading: boolean;
  readonly ownershipError: boolean;
}

function useAttachedProducts(groupId: string) {
  const trpc = useTRPC();
  const attachedQuery = useQuery(trpc.admin.listGroupProducts.queryOptions({ groupId }));
  const attachedIds = useMemo(
    () => new Set((attachedQuery.data ?? []).map((row) => row.id)),
    [attachedQuery.data],
  );
  return { attachedQuery, attachedIds };
}

export function useGroupProducts({ groupId, products }: GroupProductsArgs): GroupProductsState {
  const { attachedQuery, attachedIds } = useAttachedProducts(groupId);

  const activeProducts = useMemo(
    () => products.filter((product) => product.status !== "archived"),
    [products],
  );

  const visibleProducts = useMemo(
    () =>
      products.filter((product) => product.status !== "archived" || attachedIds.has(product.id)),
    [attachedIds, products],
  );

  const { owningGroupByProductId, ownershipLoading, ownershipError } =
    useProductOwnership(activeProducts);

  return {
    attachedLoading: attachedQuery.isLoading,
    attachedError: attachedQuery.isError,
    visibleProducts,
    attachedIds,
    owningGroupByProductId,
    ownershipLoading,
    ownershipError,
  };
}
