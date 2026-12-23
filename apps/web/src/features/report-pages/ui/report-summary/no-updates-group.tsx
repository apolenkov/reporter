"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { FoldedGroup } from "../../../../shared/ui/layout/folded-group";
import type { WeeklyPortfolioProduct } from "../../../report-sections";

export function ProductNoUpdatesGroup({
  products,
  includesDrafts,
}: {
  readonly products: readonly Pick<WeeklyPortfolioProduct, "id" | "name">[];
  readonly includesDrafts: boolean;
}): JSX.Element | null {
  const t = useTranslations("headReports");
  const tc = useTranslations("common");
  if (products.length === 0) return null;
  const count = t("reportSummary.noUpdates", { count: products.length });
  const selection = tc(includesDrafts ? "figures.draftsIncluded" : "figures.submittedOnly");
  return (
    <FoldedGroup
      label={`${count}, ${selection}`}
      revealIds={products.map((product) => `report-product-${product.id}`)}
    >
      <ul className="mt-2 space-y-1 rounded-[var(--radius)] border border-[var(--color-border-subtle)] px-4 py-2">
        {products.map((product) => (
          <li
            key={product.id}
            id={`report-product-${product.id}`}
            tabIndex={-1}
            className="scroll-mt-28 text-compact text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] hyphens-auto focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]"
          >
            {product.name}
          </li>
        ))}
      </ul>
    </FoldedGroup>
  );
}
