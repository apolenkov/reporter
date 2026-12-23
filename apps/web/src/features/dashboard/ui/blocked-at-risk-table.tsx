"use client";

import { type JSX, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { RotatingChevron } from "../../../shared/ui/report-shell/report-breadcrumb/rotating-chevron";
import type { BlockedAtRiskItem } from "../model/dashboard";
import { groupByProduct, type ProductGroup } from "../model/dashboard-escalations";
import { ProductCard } from "./blocked-at-risk-product-card";

interface BlockedAtRiskTableProps {
  readonly items: readonly BlockedAtRiskItem[];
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

function HeaderLabel({
  hasItems,
  issueCount,
}: {
  readonly hasItems: boolean;
  readonly issueCount: number;
}) {
  const t = useTranslations("headDashboard");
  return (
    <div className="flex min-w-0 items-center gap-3 text-left">
      <AlertIcon />
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span
          className={`text-base font-semibold tracking-[-0.01em] ${
            hasItems ? "text-[var(--color-destructive)]" : "text-[var(--color-muted-foreground)]"
          }`}
        >
          {t("escalations.title")}
        </span>
        <span
          className={`inline-flex items-center whitespace-nowrap rounded-[var(--radius-pill)] px-2.5 py-0.5 text-compact font-semibold ${
            hasItems
              ? "bg-[var(--color-status-blocked-bg)] text-[var(--color-destructive)]"
              : "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]"
          }`}
        >
          {t("escalations.issueCount", { count: issueCount })}
        </span>
      </div>
    </div>
  );
}

function ToggleHeader({
  hasItems,
  isExpanded,
  issueCount,
  onToggle,
}: {
  readonly hasItems: boolean;
  readonly isExpanded: boolean;
  readonly issueCount: number;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`flex w-full items-center justify-between p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)] focus-visible:ring-offset-2 ${
        hasItems ? "cursor-pointer hover:bg-[var(--color-surface-hover)]" : "cursor-default"
      }`}
      onClick={() => {
        if (hasItems) onToggle();
      }}
      disabled={!hasItems}
      aria-disabled={!hasItems}
      aria-expanded={isExpanded}
    >
      <HeaderLabel hasItems={hasItems} issueCount={issueCount} />
      <span className={hasItems ? undefined : "opacity-45"}>
        <RotatingChevron expanded={isExpanded} />
      </span>
    </button>
  );
}

// Grid-rows 1fr/0fr keeps the collapse animatable without a measured height.
function GroupPanel({
  groups,
  isExpanded,
}: {
  readonly groups: readonly ProductGroup[];
  readonly isExpanded: boolean;
}) {
  return (
    <div
      className="grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none"
      style={{ gridTemplateRows: isExpanded ? "1fr" : "0fr" }}
    >
      {/* inert + aria-hidden keep the 0fr-collapsed content out of keyboard
          order and the a11y tree; visual collapse alone leaves rows reachable. */}
      <div
        className="min-h-0 overflow-hidden"
        inert={isExpanded ? undefined : true}
        aria-hidden={!isExpanded}
      >
        <div className="space-y-3 px-4 pb-4 pt-4">
          {groups.map((group) => (
            <ProductCard key={group.productId} group={group} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function BlockedAtRiskTable({ items }: BlockedAtRiskTableProps): JSX.Element {
  // Collapsed by default. The same risk content appears in the report below,
  // so the dashboard treats this as a fast triage peek the head opens on
  // demand rather than a permanently expanded block.
  const [expanded, setExpanded] = useState(false);
  const hasItems = items.length > 0;
  const isExpanded = hasItems && expanded;
  // Cluster issues into per-product cards in the ProductAccordion idiom so a
  // product with several issues shows its name once instead of repeating it.
  const groups = groupByProduct(items);

  return (
    <div
      className={`card-surface-elevated overflow-hidden rounded-[var(--radius)] border border-[var(--card-surface-border)] ${
        hasItems ? "card-surface-fill" : "bg-[var(--color-surface-empty-tint)]"
      }`}
    >
      <ToggleHeader
        hasItems={hasItems}
        isExpanded={isExpanded}
        issueCount={items.length}
        onToggle={() => setExpanded(!expanded)}
      />

      {hasItems ? <GroupPanel groups={groups} isExpanded={isExpanded} /> : null}
    </div>
  );
}
