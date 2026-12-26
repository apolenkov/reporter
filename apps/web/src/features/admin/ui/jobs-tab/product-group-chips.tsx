"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
import type { OwningGroup } from "../products-tab/use-group-products";

function ProductGroupChipsMessage({
  kind,
  children,
}: {
  readonly kind: "loading" | "error" | "empty";
  readonly children: React.ReactNode;
}) {
  const t = useTranslations("adminCore");
  const tone =
    kind === "error" ? "text-[var(--color-destructive)]" : "text-[var(--color-muted-foreground)]";
  return (
    <span
      className={`text-xs ${kind === "empty" ? "italic " : ""}${tone}`}
      data-testid={`product-group-chips-${kind}`}
      role={kind === "loading" ? "status" : undefined}
      aria-busy={kind === "loading" ? "true" : undefined}
      aria-label={kind === "loading" ? t("products.groupsLoadingAria") : undefined}
    >
      {children}
    </span>
  );
}

// Editing lives in the Groups tab so the GroupProduct edge has one write path;
// this Products-tab surface is intentionally read-only. The table resolves
// ownership for every row in one batched query.
export interface ProductGroupsView {
  readonly group: OwningGroup | undefined;
  readonly isLoading: boolean;
  readonly isError: boolean;
}

function OwningGroupList({ group }: { readonly group: OwningGroup }) {
  const t = useTranslations("adminCore");
  return (
    <ul
      className="flex flex-wrap gap-1"
      data-testid="product-group-chips"
      aria-label={t("products.groupsListAria")}
    >
      {/* Long group names read as flat tags: a small radius, not a pill. */}
      <li className="inline-block max-w-full break-words rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-0.5 text-xs font-medium text-[var(--color-foreground)]">
        <WholeWords text={group.name} />
      </li>
    </ul>
  );
}

export function ProductGroupChips({ group, isLoading, isError }: ProductGroupsView): JSX.Element {
  const t = useTranslations("adminCore");
  if (isLoading) {
    return (
      <ProductGroupChipsMessage kind="loading">
        {t("products.groupsLoading")}
      </ProductGroupChipsMessage>
    );
  }
  if (isError) {
    return (
      <ProductGroupChipsMessage kind="error">
        {t("products.groupsUnavailable")}
      </ProductGroupChipsMessage>
    );
  }
  if (group === undefined) {
    return (
      <ProductGroupChipsMessage kind="empty">{t("products.noGroups")}</ProductGroupChipsMessage>
    );
  }
  return <OwningGroupList group={group} />;
}
