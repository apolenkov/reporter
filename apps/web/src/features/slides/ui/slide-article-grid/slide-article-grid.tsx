import type { TrafficLightStatus } from "@weeklyreport/shared";
import { AlertTriangle, ArrowRight, Box, CornerDownRight, FileText, Target } from "lucide-react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { UnbackedMarkNote } from "../../../../shared/ui/feedback/slide-status-badge";
import { columnsRowCount } from "../../model/slide-grid-authors/slide-grid-cells";
import type { GridAuthor, GridColumnKey } from "../../model/slide-grid-authors/slide-grid-model";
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

/** The title of a one-product slide shows the worst status, so the product's own status says its word here. */
function UntitledProductStatus({
  status,
  name,
}: {
  readonly status: TrafficLightStatus | null;
  readonly name: string;
}) {
  const locale = useAppLocale();
  const Icon = status === null ? null : SLIDE_PRODUCT_STATUS_PRESENTATION[status].Icon;
  return (
    <h3 className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-foreground)] sm:float-right sm:mb-0 sm:ml-3">
      {Icon === null ? null : <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
      {status === null ? null : <span>{slideProductStatusLabel(status, locale)}</span>}{" "}
      <span className="sr-only">{name}</span>
    </h3>
  );
}

function SubsectionHeader({
  subsection,
  hiddenLinkedProductId,
}: {
  readonly subsection: GridSubsection;
  readonly hiddenLinkedProductId: string | undefined;
}) {
  const t = useTranslations("siteSlides");
  if (subsection.kind === "product-level") {
    return (
      <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        <Box aria-hidden="true" className="h-3 w-3" />
        {subsection.name}
      </span>
    );
  }
  const linkedProducts = subsection.linkedProducts.filter(
    (product) => product.productId !== hiddenLinkedProductId,
  );
  return (
    <div className="min-w-0 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)] hyphens-auto">
      {/* Inline flow keeps the marker glued to the first word of a long name. */}
      <div className="min-w-0 break-words">
        <CornerDownRight aria-hidden="true" className="mr-1.5 inline h-3 w-3 align-middle" />
        {subsection.status == null ? null : (
          <span className="mr-1.5 inline-flex align-middle">
            <ProductStatusMark status={subsection.status} />
          </span>
        )}
        {subsection.name}
        {linkedProducts.length > 0 && (
          <span className="ml-1.5 min-w-0 break-words font-normal normal-case tracking-normal">
            {t("subsection.linkedProducts", {
              names: linkedProducts.map((product) => product.productName).join(", "),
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
  separated,
  authorsById,
  hiddenLinkedProductId,
  onRowActivate,
}: {
  readonly subsection: GridSubsection;
  /** Draws the dashed line that parts this subsection from what is above it. */
  readonly separated: boolean;
  readonly authorsById: ReadonlyMap<string, GridAuthor>;
  readonly hiddenLinkedProductId: string | undefined;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}) {
  const t = useTranslations("siteSlides");
  // A record-less subsection (status-only project) collapses to its header —
  // a 4-column row of em-dashes says nothing the status dot doesn't.
  const empty = columnsRowCount(subsection.columns) === 0;
  return (
    <div
      className={separated ? "border-t border-dashed border-[var(--card-surface-border)] pt-2" : ""}
    >
      <SubsectionHeader subsection={subsection} hiddenLinkedProductId={hiddenLinkedProductId} />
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
  hideProductName = false,
  onRowActivate,
}: {
  readonly card: GridProductCard;
  readonly authorsById: ReadonlyMap<string, GridAuthor>;
  readonly hideProductName?: boolean | undefined;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}): JSX.Element {
  const t = useTranslations("siteSlides");
  if (card.noData) {
    return (
      <div
        data-testid="slide-product-empty"
        className="flex flex-col items-start gap-1 rounded-[var(--radius)] border border-dashed border-[var(--color-border)] px-4 py-2.5 text-sm text-[var(--color-muted-foreground)] sm:flex-row sm:items-center sm:gap-2"
      >
        <span
          className={
            hideProductName ? "sr-only" : "min-w-0 break-words hyphens-auto font-medium sm:truncate"
          }
        >
          {card.name}
        </span>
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
      className={`relative space-y-2.5 rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--color-card)] px-4 py-3 ${stripe}`}
    >
      {hideProductName ? (
        <UntitledProductStatus status={card.status ?? null} name={card.name} />
      ) : (
        <h3 className="flex min-w-0 items-center gap-2 text-base font-semibold text-[var(--color-foreground)] [hyphenate-limit-chars:8_4_4]">
          {card.status == null ? null : <ProductStatusMark status={card.status} />}
          {card.status == null ? null : " "}
          <span className="min-w-0 break-words">{card.name}</span>
        </h3>
      )}
      <UnbackedMarkNote mark={card.unbackedMark} />
      {card.subsections.map((subsection, index) => (
        <SubsectionRow
          key={subsection.id}
          subsection={subsection}
          separated={index > 0 || !hideProductName}
          authorsById={authorsById}
          hiddenLinkedProductId={hideProductName ? card.id : undefined}
          onRowActivate={onRowActivate}
        />
      ))}
    </section>
  );
}
