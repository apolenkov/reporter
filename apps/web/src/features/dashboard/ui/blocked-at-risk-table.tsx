"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import type { BlockedAtRiskItem } from "../model/dashboard";
import { groupByProduct, type ProductGroup } from "../model/dashboard-escalations";
import { ProductCard } from "./blocked-at-risk-product-card";

const PREVIEW_LIMIT = 3;
const SEVERITY_ORDER = { blocked: 0, "at-risk": 1 } as const;

function orderBySeverity(items: readonly BlockedAtRiskItem[]): readonly BlockedAtRiskItem[] {
  return items.toSorted(
    (left, right) => SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity],
  );
}

interface BlockedAtRiskTableProps {
  readonly items: readonly BlockedAtRiskItem[];
  readonly expanded?: boolean | undefined;
  readonly onExpandedChange?: ((expanded: boolean) => void) | undefined;
}

function AlertIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 flex-shrink-0"
      style={{ color: "var(--color-destructive)" }}
      stroke="currentColor"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function BlockHeader({
  hasItems,
  issueCount,
  includesDrafts,
}: {
  readonly hasItems: boolean;
  readonly issueCount: number;
  readonly includesDrafts: boolean | undefined;
}) {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  return (
    <div className="flex items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 items-center gap-3 text-left">
        <AlertIcon />
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2
            id="blocked-at-risk-heading"
            className={`text-base font-semibold tracking-[-0.01em] ${
              hasItems ? "text-[var(--color-destructive)]" : "text-[var(--color-muted-foreground)]"
            }`}
          >
            {t("escalations.title")}
          </h2>
          <Badge tone={hasItems ? "blocked" : "neutral"} className="whitespace-nowrap text-compact">
            {t("escalations.issueCount", { count: issueCount })}
          </Badge>
          {includesDrafts === undefined ? null : (
            <span className="inline-block text-xs text-[var(--color-muted-foreground)] first-letter:uppercase">
              {tc(includesDrafts ? "figures.draftsIncluded" : "figures.submittedOnly")}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function BlockBody({
  contentId,
  groups,
  hasMore,
  isExpanded,
  previewItems,
  remaining,
  onToggle,
}: {
  readonly contentId: string;
  readonly groups: readonly ProductGroup[];
  readonly hasMore: boolean;
  readonly isExpanded: boolean;
  readonly previewItems: ReadonlySet<BlockedAtRiskItem> | undefined;
  readonly remaining: number;
  readonly onToggle: () => void;
}) {
  const t = useTranslations("headDashboard");
  const toggleLabel = isExpanded
    ? t("escalations.collapse")
    : t("escalations.showMore", { count: remaining });
  return (
    <div id={contentId} className="space-y-3 px-4 pb-4 pt-4">
      {groups.map((group) => {
        const items = previewItems
          ? group.items.filter((item) => previewItems.has(item))
          : group.items;
        return items.length > 0 ? (
          <ProductCard key={group.productId} group={group} items={items} />
        ) : null;
      })}
      {hasMore ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={isExpanded}
            aria-controls={contentId}
            onClick={onToggle}
          >
            {toggleLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function BlockedAtRiskTable({
  items,
  expanded,
  onExpandedChange,
}: BlockedAtRiskTableProps): JSX.Element {
  const [localExpanded, setLocalExpanded] = useState(false);
  const contentId = useId();
  const hasItems = items.length > 0;
  const isExpanded = expanded ?? localExpanded;
  const orderedItems = orderBySeverity(items);
  const hasMore = orderedItems.length > PREVIEW_LIMIT;
  const previewItems = new Set(orderedItems.slice(0, PREVIEW_LIMIT));
  const groups = groupByProduct(orderedItems);

  function toggleExpanded(): void {
    if (expanded === undefined) setLocalExpanded(!isExpanded);
    onExpandedChange?.(!isExpanded);
  }

  return (
    <section
      id="blocked-at-risk-block"
      tabIndex={-1}
      aria-labelledby="blocked-at-risk-heading"
      className={`card-surface-elevated scroll-mt-4 overflow-hidden rounded-[var(--radius)] border border-[var(--card-surface-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2 ${
        hasItems ? "card-surface-fill" : "bg-[var(--color-surface-empty-tint)]"
      }`}
    >
      <BlockHeader
        hasItems={hasItems}
        issueCount={items.length}
        includesDrafts={items[0]?.includesDrafts}
      />
      {hasItems ? (
        <BlockBody
          contentId={contentId}
          groups={groups}
          hasMore={hasMore}
          isExpanded={isExpanded}
          previewItems={isExpanded ? undefined : previewItems}
          remaining={orderedItems.length - PREVIEW_LIMIT}
          onToggle={toggleExpanded}
        />
      ) : null}
    </section>
  );
}
