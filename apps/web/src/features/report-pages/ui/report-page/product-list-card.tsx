"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useHydratedClient } from "../../../../shared/hooks/browser/use-hydrated-client";
import { figureScopeText } from "../../../../shared/lib/format/figure-scope";
import { FoldedGroup } from "../../../../shared/ui/layout/folded-group";
import { ToggleLabel } from "../../../../shared/ui/layout/toggle-label";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
import type { WeeklyProductReport } from "../../../report-sections";
import type { AccordionReviewContext, SubmissionFilter } from "../../../review";
import {
  buildProductList,
  type ProductListModel,
  type QuietProduct,
  statusCountsText,
} from "./product-list-model";
import { ProductRow } from "./product-row";

export const REPORT_CARD_CLASS =
  "rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--color-card)] px-4 py-2 md:px-5";

const FILTERS = [
  { value: "submitted", labelKey: "page.filterSubmitted" },
  { value: "all", labelKey: "page.filterAll" },
] as const;

function FilterTrigger({ value }: { readonly value: SubmissionFilter }) {
  const t = useTranslations("headReports");
  return (
    <DropdownMenuTrigger asChild>
      <Button
        type="button"
        variant="ghost"
        size="touch"
        disabled={!useHydratedClient()}
        className="text-compact font-semibold text-[var(--color-brand-accent)]"
      >
        <ToggleLabel
          active={value === "all"}
          on={t("page.filterAll")}
          off={t("page.filterSubmitted")}
        />
        <ChevronDown aria-hidden="true" className="size-4" />
      </Button>
    </DropdownMenuTrigger>
  );
}

function FilterChoices({ value, onChange }: NonNullable<ProductListCardProps["filter"]>) {
  const t = useTranslations("headReports");
  return (
    <DropdownMenu>
      <FilterTrigger value={value} />
      <DropdownMenuContent align="end" aria-label={t("page.filterAria")}>
        {FILTERS.map((filter) => (
          <DropdownMenuItem
            key={filter.value}
            aria-current={value === filter.value}
            className="min-h-[var(--touch-target-min)] gap-2"
            onSelect={() => {
              onChange(filter.value);
            }}
          >
            <Check
              aria-hidden="true"
              className={value === filter.value ? "size-4" : "invisible size-4"}
            />
            {t(filter.labelKey)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type SubmissionFilterProps = NonNullable<ProductListCardProps["filter"]>;

export function SubmissionFilterMenu(props: SubmissionFilterProps): JSX.Element {
  const t = useTranslations("headReports");
  const shown = props.value === "all";
  return (
    <div
      className="ml-auto flex min-w-0 flex-wrap items-center gap-x-2 text-compact"
      data-print-hide="true"
    >
      <FilterChoices {...props} />
      <div className="max-sm:max-w-32">
        <ToggleLabel active={shown} on={t("page.draftsShown")} off={t("page.draftsHidden")} />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="touch"
        disabled={!shown}
        aria-hidden={!shown}
        className={shown ? undefined : "invisible"}
        onClick={() => {
          props.onChange("submitted");
        }}
      >
        {t("page.hideDrafts")}
      </Button>
    </div>
  );
}

interface ProductListCardProps {
  readonly model: ProductListModel;
  readonly includesDrafts: boolean;
  /** Absent where the reader has no choice of sections. */
  readonly filter:
    | { readonly value: SubmissionFilter; readonly onChange: (next: SubmissionFilter) => void }
    | undefined;
  readonly focusedProductId: string | undefined;
  readonly scrollTargetProductId: string | undefined;
  readonly navigationEpochs: ReadonlyMap<string, number>;
  readonly openContent: boolean;
  readonly review: AccordionReviewContext | undefined;
  readonly onOpenDraft: (productId: string) => void;
}

type RowState = Omit<ProductListCardProps, "model" | "includesDrafts" | "filter"> & {
  /** Sets the anchors apart where one product stands under several leads. */
  readonly rootPrefix?: string | undefined;
  readonly cardLead?: string | undefined;
};

const PRODUCT_ANCHOR = "report-product-";

function anchorOf(state: RowState, id: string): string {
  return `${state.rootPrefix ?? PRODUCT_ANCHOR}${id}`;
}

function ModelRow({
  row,
  state,
}: {
  readonly row: ProductListModel["rows"][number];
  readonly state: RowState;
}) {
  return (
    <ProductRow
      row={row}
      rootId={anchorOf(state, row.id)}
      cardLead={state.cardLead}
      defaultOpen={state.focusedProductId === row.id || state.openContent}
      highlighted={state.focusedProductId === row.id}
      scrollIntoView={state.scrollTargetProductId === row.id}
      navigationEpoch={state.navigationEpochs.get(row.id) ?? 0}
      review={state.review}
      onOpenDraft={state.onOpenDraft}
    />
  );
}

function QuietItem({
  product,
  state,
}: {
  readonly product: QuietProduct;
  readonly state: RowState;
}) {
  return (
    <li>
      {product.row ? (
        <ModelRow row={product.row} state={state} />
      ) : (
        <h3
          id={anchorOf(state, product.id)}
          tabIndex={-1}
          className="m-0 scroll-mt-28 border-t border-[var(--color-border-subtle)] py-2.5 text-compact font-normal [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]"
        >
          <WholeWords text={product.name} />
        </h3>
      )}
    </li>
  );
}

function quietNames(products: readonly QuietProduct[], t: AppTranslator<"headReports">): string {
  return products
    .map(({ name, otherGroup }) => (otherGroup ? `${name} (${t("page.otherGroup")})` : name))
    .join(", ");
}

function QuietList({
  products,
  state,
}: {
  readonly products: readonly QuietProduct[];
  readonly state: RowState;
}) {
  return (
    <ul>
      {products.map((product) => (
        <QuietItem key={product.id} product={product} state={state} />
      ))}
    </ul>
  );
}

function QuietProducts({
  products,
  state,
  includesDrafts,
}: {
  readonly products: readonly QuietProduct[];
  readonly state: RowState;
  readonly includesDrafts: boolean;
}) {
  const t = useTranslations("headReports");
  const tc = useTranslations("common");
  if (products.length === 0) return null;
  const label = `${t("page.noRecords", { count: products.length })}, ${figureScopeText(includesDrafts, tc)}`;
  const names = quietNames(products, t);
  return (
    <div className="border-t border-[var(--color-border-subtle)]">
      {/* A folded group stays off paper; the names must not. */}
      <p className="hidden text-compact print:block">{`${label} — ${names}`}</p>
      <FoldedGroup
        line
        label={label}
        detail={names}
        defaultExpanded={products.some(({ id }) => id === state.focusedProductId)}
        revealIds={products.map((product) => anchorOf(state, product.id))}
      >
        <QuietList products={products} state={state} />
      </FoldedGroup>
    </div>
  );
}

const NO_EPOCHS: ReadonlyMap<string, number> = new Map();

// A lead's card lists only what its sections hold, so no row waits for a draft.
function noDraft(): void {
  return undefined;
}

/** The products of one lead, as the rows of the product list. */
export function ReportProducts({
  reports,
  includesDrafts,
  ...state
}: Omit<RowState, "navigationEpochs" | "onOpenDraft"> & {
  readonly reports: readonly WeeklyProductReport[];
  readonly includesDrafts: boolean;
}): JSX.Element {
  const model = buildProductList({ portfolio: [], allProducts: reports, shownProducts: reports });
  const rows = { ...state, navigationEpochs: NO_EPOCHS, onOpenDraft: noDraft };
  return (
    <>
      {model.rows.map((row) => (
        <ModelRow key={row.id} row={row} state={rows} />
      ))}
      <QuietProducts products={model.quiet} state={rows} includesDrafts={includesDrafts} />
    </>
  );
}

function ProductListHeader({
  model,
  filter,
  includesDrafts,
}: Pick<ProductListCardProps, "model" | "filter" | "includesDrafts">): JSX.Element {
  const t = useTranslations("headReports");
  const list = statusCountsText(
    [...model.rows.map((row) => row.headline.status), ...model.quiet.map(({ status }) => status)],
    t,
  );
  return (
    <div className="flex flex-wrap items-center gap-x-3 py-1">
      <h2 className="text-lg font-semibold">{t("page.productsTitle", { count: model.total })}</h2>
      <span className="text-compact text-[var(--color-muted-foreground)]">
        {t(includesDrafts ? "page.statusesWithDrafts" : "page.statusesSubmitted", { list })}
      </span>
      {filter ? <SubmissionFilterMenu {...filter} /> : null}
    </div>
  );
}

/** Every product of the report once: its status, one line of substance, its leads. */
export function ProductListCard(props: ProductListCardProps): JSX.Element | null {
  const t = useTranslations("headReports");
  const { model, filter } = props;
  // The filter stays even over an empty list: it is the way to the drafts.
  if (model.total === 0 && !filter) return null;
  return (
    <section className={REPORT_CARD_CLASS} data-feedback-anchor="report-products">
      <ProductListHeader model={model} filter={filter} includesDrafts={props.includesDrafts} />
      {model.rows.map((row) => (
        <ModelRow key={row.id} row={row} state={props} />
      ))}
      <QuietProducts products={model.quiet} state={props} includesDrafts={props.includesDrafts} />
      {model.unbackedCount > 0 ? (
        <p className="border-t border-[var(--color-border-subtle)] py-2 text-compact text-[var(--color-muted-foreground)]">
          {t("page.unbacked", { count: model.unbackedCount })}
        </p>
      ) : null}
    </section>
  );
}
