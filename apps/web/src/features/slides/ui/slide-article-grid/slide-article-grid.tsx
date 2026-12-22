import { type TrafficLightStatus, trafficLightToCanonical } from "@weeklyreport/shared";
import { AlertTriangle, ArrowRight, Box, CornerDownRight, FileText, Target } from "lucide-react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { statusDotClassName, statusLabel } from "../../../../shared/lib/status/status-presentation";
import { UnbackedMarkNote } from "../../../../shared/ui/feedback/slide-status-badge";
import { columnsRowCount } from "../../model/slide-grid-authors/slide-grid-cells";
import type {
  GridAuthor,
  GridColumnKey,
  SlideTrafficStatus,
} from "../../model/slide-grid-authors/slide-grid-model";
import type {
  GridProductCard,
  GridSubsection,
} from "../../model/slide-grid-authors/slide-grid-products";
import { SLIDE_GRID_CLASS } from "../slide-layout/slide-layout";
import {
  SLIDE_PRODUCT_STATUS_PRESENTATION,
  slideProductStatusLabel,
} from "../slide-layout/slide-product-status";
import { SlideCell, type SlideRowActivateHandler } from "./slide-article-rows";

// Desktop columns align across every subsection; mobile reads the same cells in order.
const COLUMNS: readonly {
  readonly key: GridColumnKey;
  readonly icon: typeof Target;
  readonly accent: string;
}[] = [
  {
    key: "current",
    icon: Target,
    accent: "text-[var(--color-primary)] border-[var(--color-primary)]",
  },
  {
    key: "next",
    icon: ArrowRight,
    accent: "text-[var(--color-foreground)] border-[var(--color-foreground)]",
  },
  {
    key: "risks",
    icon: AlertTriangle,
    accent: "text-[var(--color-chip-at-risk-text)] border-[var(--color-status-dot-at-risk)]",
  },
  {
    key: "decisions",
    icon: FileText,
    accent: "text-[var(--color-decisions-accent)] border-[var(--color-decisions-accent)]",
  },
];

export function SlideColumnHeaderRow(): JSX.Element {
  const t = useTranslations("siteSlides");
  return (
    <div className={`hidden sm:grid ${SLIDE_GRID_CLASS}`} data-testid="slide-column-headers">
      {COLUMNS.map(({ key, icon: Icon, accent }) => (
        <span
          key={key}
          className={`flex items-center gap-1.5 border-b-2 pb-1 text-xs font-semibold ${accent}`}
        >
          <Icon aria-hidden="true" className="h-3.5 w-3.5" />
          {t(`columns.${key}`)}
        </span>
      ))}
    </div>
  );
}

function StatusDot({ status }: { readonly status: SlideTrafficStatus }) {
  const locale = useAppLocale();
  if (status == null) return null;
  const canonical = trafficLightToCanonical(status);
  return (
    <>
      <span
        aria-hidden="true"
        className={`mr-1.5 inline-block h-2 w-2 shrink-0 rounded-full align-middle ${statusDotClassName(canonical)}`}
      />
      <span className="sr-only">{statusLabel(canonical, "screen", locale)}</span>
    </>
  );
}

function ProductStatusMark({ status }: { readonly status: TrafficLightStatus }) {
  const locale = useAppLocale();
  const presentation = SLIDE_PRODUCT_STATUS_PRESENTATION[status];
  const Icon = presentation.Icon;
  // role="img" takes its name from aria-label only; a second hidden copy of
  // the label is a mechanism some AT can read twice.
  return (
    <span
      role="img"
      aria-label={slideProductStatusLabel(status, locale)}
      className="inline-flex h-4 w-4 shrink-0 items-center justify-center"
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
    </span>
  );
}

function SubsectionHeader({ subsection }: { readonly subsection: GridSubsection }) {
  const t = useTranslations("siteSlides");
  if (subsection.kind === "product-level") {
    return (
      <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        <Box aria-hidden="true" className="h-3 w-3" />
        {subsection.name}
      </span>
    );
  }
  return (
    <div className="min-w-0 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
      {/* Inline flow keeps the marker glued to the first word of a long name. */}
      <div className="min-w-0">
        <CornerDownRight aria-hidden="true" className="mr-1.5 inline h-3 w-3 align-middle" />
        <StatusDot status={subsection.status} />
        {subsection.name}
        {subsection.linkedProducts.length > 0 && (
          <span className="ml-1.5 min-w-0 break-words font-normal normal-case tracking-normal">
            {t("subsection.linkedProducts", {
              names: subsection.linkedProducts.map((product) => product.productName).join(", "),
            })}
          </span>
        )}
      </div>
      {subsection.note ? (
        <div className="mt-0.5 break-words font-normal normal-case tracking-normal text-[var(--color-foreground)]">
          {subsection.note}
        </div>
      ) : null}
    </div>
  );
}

function SubsectionRow({
  subsection,
  authorsById,
  onRowActivate,
}: {
  readonly subsection: GridSubsection;
  readonly authorsById: ReadonlyMap<string, GridAuthor>;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}) {
  const t = useTranslations("siteSlides");
  // A record-less subsection (status-only project) collapses to its header —
  // a 4-column row of em-dashes says nothing the status dot doesn't.
  const empty = columnsRowCount(subsection.columns) === 0;
  return (
    <div className="border-t border-dashed border-[var(--card-surface-border)] pt-2">
      <SubsectionHeader subsection={subsection} />
      {!empty && (
        <div className={`grid ${SLIDE_GRID_CLASS} mt-1.5`}>
          {COLUMNS.map(({ key, icon: Icon, accent }) => {
            const label = t(`columns.${key}`);
            // On a phone an empty cell drops its heading and shows one
            // "No <label>" line instead of a ruled heading above a lone dash.
            const cellEmpty = subsection.columns[key].length === 0;
            return (
              <div key={key} className="min-w-0">
                <h4
                  className={`mb-1.5 flex items-center gap-1.5 border-b-2 pb-1 text-xs font-semibold sm:hidden ${accent} ${cellEmpty ? "max-sm:hidden" : ""}`}
                >
                  <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  {label}
                </h4>
                <SlideCell
                  rows={subsection.columns[key]}
                  authorsById={authorsById}
                  showStages={subsection.showStages}
                  label={label}
                  columnKey={key}
                  onRowActivate={onRowActivate}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// One product card: status stripe + dot + name, then product-level and
// per-project subsections on the shared grid. A product with no records this
// period renders as a collapsed dashed row.
export function SlideProductCard({
  card,
  authorsById,
  onRowActivate,
}: {
  readonly card: GridProductCard;
  readonly authorsById: ReadonlyMap<string, GridAuthor>;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}): JSX.Element {
  const t = useTranslations("siteSlides");
  if (card.noData) {
    return (
      <div
        data-testid="slide-product-empty"
        className="flex flex-col items-start gap-1 rounded-[var(--radius)] border border-dashed border-[var(--color-border)] px-4 py-2.5 text-sm text-[var(--color-muted-foreground)] sm:flex-row sm:items-center sm:gap-2"
      >
        <span className="min-w-0 break-words font-medium sm:truncate">{card.name}</span>
        <span className="text-compact">{t("empty.noStatusForPeriod")}</span>
      </div>
    );
  }
  const stripe =
    card.status == null ? "" : SLIDE_PRODUCT_STATUS_PRESENTATION[card.status].stripeClassName;
  return (
    <section
      data-testid="slide-product-card"
      aria-label={card.name}
      className={`space-y-2.5 rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--color-card)] px-4 py-3 ${stripe}`}
    >
      <h3 className="flex min-w-0 items-center gap-2 text-base font-semibold text-[var(--color-foreground)]">
        {card.status == null ? null : <ProductStatusMark status={card.status} />}
        {card.status == null ? null : " "}
        <span className="min-w-0 break-words" title={card.name}>
          {card.name}
        </span>
      </h3>
      <UnbackedMarkNote mark={card.unbackedMark} />
      {card.subsections.map((subsection) => (
        <SubsectionRow
          key={subsection.id}
          subsection={subsection}
          authorsById={authorsById}
          onRowActivate={onRowActivate}
        />
      ))}
    </section>
  );
}
