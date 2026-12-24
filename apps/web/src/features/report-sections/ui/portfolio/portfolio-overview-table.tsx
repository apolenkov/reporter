"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type {
  LeadOverviewRow,
  WeeklyPortfolioProduct,
} from "../../model/weekly-report-groupers/weekly-report-types";
import { LeadOverviewCard, ProductOverviewCard } from "./portfolio-overview-cards";

// Overview band matches report scope: a dense table of contents of products or
// leads (activation jumps to that section). Navigation is a lifted callback —
// the report surface owns scroll/focus state, never the DOM.
type PortfolioOverviewTableProps =
  | {
      readonly scope?: "product";
      readonly products: WeeklyPortfolioProduct[];
      readonly mountedProductIds?: ReadonlySet<string>;
      readonly showSectionFilter?: boolean | undefined;
      readonly includesDrafts?: boolean | undefined;
      readonly onNavigate: (productId: string) => void;
    }
  | {
      readonly scope: "lead";
      readonly leads: readonly LeadOverviewRow[];
      readonly showSectionFilter?: boolean | undefined;
      readonly includesDrafts?: boolean | undefined;
      readonly onNavigate: (leadId: string) => void;
    };

function GridIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 flex-shrink-0"
      style={{ color: "var(--color-primary)" }}
      stroke="currentColor"
      fill="none"
      strokeWidth={2}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
    </svg>
  );
}

// Says which sections the tiles below are counted from.
function FiguresScope({ includesDrafts }: { readonly includesDrafts: boolean | undefined }) {
  const tc = useTranslations("common");
  if (includesDrafts === undefined) return null;
  return (
    <span className="block text-xs text-[var(--color-muted-foreground)] first-letter:uppercase">
      {tc(includesDrafts ? "figures.draftsIncluded" : "figures.submittedOnly")}
    </span>
  );
}

function PortfolioOverviewGrid({
  props,
  products,
}: {
  readonly props: PortfolioOverviewTableProps;
  readonly products: readonly WeeklyPortfolioProduct[];
}) {
  if (props.scope === "lead") {
    return (
      <div className="grid gap-1.5 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
        {props.leads.map((lead) => (
          <LeadOverviewCard key={lead.id} lead={lead} onNavigate={props.onNavigate} />
        ))}
      </div>
    );
  }
  return (
    <div className="grid gap-1.5 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((product) => (
        <ProductOverviewCard
          key={product.id}
          product={product}
          controlsDetails={props.mountedProductIds?.has(product.id) === true}
          onNavigate={props.onNavigate}
        />
      ))}
    </div>
  );
}

interface OverviewScope {
  readonly isLead: boolean;
  readonly products: readonly WeeklyPortfolioProduct[];
  readonly leads: readonly LeadOverviewRow[];
}

function scopeRows(props: PortfolioOverviewTableProps): OverviewScope {
  const isLead = props.scope === "lead";
  const products = props.scope === "lead" ? [] : props.products;
  const leads = props.scope === "lead" ? props.leads : [];
  return { isLead, products, leads };
}

function OverviewHeading({ isLead, products, leads }: OverviewScope) {
  const t = useTranslations("headReports");
  const count = isLead ? leads.length : products.length;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <GridIcon />
      <h2 className="text-base font-semibold tracking-[-0.01em] text-[var(--color-primary)]">
        {isLead ? t("portfolio.reportersOverview") : t("portfolio.portfolioOverview")}
      </h2>
      <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-2.5 py-0.5 text-compact font-semibold text-[var(--color-muted-foreground)]">
        {isLead
          ? t("portfolio.countReporters", { count })
          : t("portfolio.countProducts", { count })}
      </span>
    </div>
  );
}

function markedCount({ isLead, products, leads }: OverviewScope): number {
  return isLead
    ? new Set(leads.flatMap((lead) => lead.markedProductIds)).size
    : products.filter((product) => product.unbackedMark !== undefined).length;
}

function OverviewSubtitle({
  isLead,
  showSectionFilter,
}: {
  readonly isLead: boolean;
  readonly showSectionFilter: boolean | undefined;
}) {
  const t = useTranslations("headReports");
  const productSubtitleKey =
    showSectionFilter === true
      ? ("portfolio.subtitleProduct" as const)
      : ("reportSummary.portfolioSubtitleNoFilter" as const);
  return (
    <span className="mt-1 block text-compact text-[var(--color-muted-foreground)]">
      {isLead ? t("portfolio.subtitleLead") : t(productSubtitleKey)}
    </span>
  );
}

function MarkedLine({ marked }: { readonly marked: number }) {
  const tc = useTranslations("common");
  return marked > 0 ? (
    <span className="mt-0.5 block text-xs font-medium text-[var(--color-foreground)]">
      {tc("statuses.markedCount", { count: marked })}
    </span>
  ) : null;
}

export function PortfolioOverviewTable(props: PortfolioOverviewTableProps): JSX.Element | null {
  const scope = scopeRows(props);
  const linkedProducts = scope.products.filter((product) => product.hasContent);
  if (scope.leads.length + linkedProducts.length === 0) return null;
  return (
    <div
      className="card-surface mt-4"
      data-layout-key="report-overview-band"
      data-layout-stability="position-width"
    >
      <div className="flex w-full items-center justify-between p-4">
        <div className="min-w-0">
          <OverviewHeading {...scope} />
          <OverviewSubtitle isLead={scope.isLead} showSectionFilter={props.showSectionFilter} />
          <FiguresScope includesDrafts={props.includesDrafts} />
          <MarkedLine marked={markedCount(scope)} />
        </div>
      </div>

      <PortfolioOverviewGrid props={props} products={linkedProducts} />
    </div>
  );
}
