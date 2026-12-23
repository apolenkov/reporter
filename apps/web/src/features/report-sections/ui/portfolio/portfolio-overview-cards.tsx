"use client";

import { shortNameFromName } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { createElement, type JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import {
  statusIcon,
  statusIconClassName,
  statusLabel,
} from "../../../../shared/lib/status/status-presentation";
import type {
  LeadOverviewRow,
  WeeklyPortfolioProduct,
  WeeklyProductStatus,
} from "../../model/weekly-report-groupers/weekly-report-types";

// A compact table-of-contents link: the section itself carries owners, counts
// and records. The status shape stays, and so do the notes that only the
// overview can give: another group's product and what drafts change.
function EntryName({ name, notes }: { readonly name: string; readonly notes: readonly string[] }) {
  return (
    <span className="min-w-0 flex-1 [overflow-wrap:anywhere] hyphens-auto">
      {name}
      {notes.map((note) => (
        <span key={note} className="block text-xs font-normal text-[var(--color-muted-foreground)]">
          {note}
        </span>
      ))}
    </span>
  );
}

function EntryStatus({ status }: { readonly status: WeeklyProductStatus }) {
  const locale = useAppLocale();
  return (
    <>
      <span className="text-xs font-normal text-[var(--color-muted-foreground)] max-sm:sr-only sm:shrink-0">
        {statusLabel(status, "screen", locale)}
      </span>
      <span
        aria-hidden="true"
        data-print-hide="true"
        className="shrink-0 text-[var(--color-muted-foreground)]"
      >
        ↓
      </span>
    </>
  );
}

interface OverviewEntryProps {
  readonly name: string;
  readonly status: WeeklyProductStatus;
  readonly notes?: readonly string[];
  readonly title: string;
  readonly controls?: string | undefined;
  readonly onOpen: () => void;
}

function OverviewEntry({
  name,
  status,
  notes = [],
  title,
  controls,
  onOpen,
}: OverviewEntryProps): JSX.Element {
  return (
    <Button
      variant="bare"
      type="button"
      data-print-content="true"
      data-print-card="true"
      className="flex min-h-[var(--touch-target-min)] w-full min-w-0 items-center gap-2 rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)]/70 px-3 py-2 text-left text-compact font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      title={title}
      aria-controls={controls}
      onClick={onOpen}
    >
      {createElement(statusIcon(status, "product"), {
        "aria-hidden": true,
        className: `h-4 w-4 shrink-0 ${statusIconClassName(status)}`,
      })}
      <EntryName name={name} notes={notes} /> <EntryStatus status={status} />
    </Button>
  );
}

export function LeadOverviewCard({
  lead,
  onNavigate,
}: {
  readonly lead: LeadOverviewRow;
  readonly onNavigate: (leadId: string) => void;
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <OverviewEntry
      name={shortNameFromName(lead.name)}
      status={lead.worstStatus}
      title={t("portfolio.jumpToLeadTitle", { name: lead.name })}
      onOpen={() => {
        onNavigate(lead.id);
      }}
    />
  );
}

export function ProductOverviewCard({
  product,
  onNavigate,
  controlsDetails,
}: {
  readonly product: WeeklyPortfolioProduct;
  readonly onNavigate: (productId: string) => void;
  readonly controlsDetails: boolean;
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <OverviewEntry
      name={product.name}
      status={product.status}
      notes={[product.ownerNote, product.draftNote].filter((note) => note !== undefined)}
      title={t("portfolio.openProductTitle", { name: product.name })}
      controls={controlsDetails ? `report-product-${product.id}` : undefined}
      onOpen={() => {
        onNavigate(product.id);
      }}
    />
  );
}
