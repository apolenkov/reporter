"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { FoldedGroup } from "../../../../shared/ui/layout/folded-group";
import type { WeeklyPortfolioProduct } from "../../../report-sections";

export function ProductNoUpdatesGroup({
  products,
}: {
  readonly products: readonly Pick<WeeklyPortfolioProduct, "id" | "name">[];
}): JSX.Element | null {
  const t = useTranslations("headReports");
  if (products.length === 0) return null;
  return (
    <FoldedGroup label={t("reportSummary.noUpdates", { count: products.length })}>
      <ul className="mt-2 space-y-1 rounded-[var(--radius)] border border-[var(--color-border-subtle)] px-4 py-2">
        {products.map((product) => (
          <li
            key={product.id}
            className="text-compact text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] hyphens-auto"
          >
            {product.name}
          </li>
        ))}
      </ul>
    </FoldedGroup>
  );
}
