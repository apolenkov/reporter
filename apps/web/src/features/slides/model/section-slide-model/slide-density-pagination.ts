import { aggregateTrafficLight } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { SectionSlideModel, SlideProduct } from "../section-slide-contracts";
import type {
  GridColumnKey,
  GridPriorityCard,
  GridRow,
  SlideGridModel,
} from "../slide-grid-authors/slide-grid-model";
import type { GridProductCard, GridSubsection } from "../slide-grid-authors/slide-grid-products";
import { COLUMN_ORDER } from "../slide-grid-authors/slide-grid-rows";

export type SlideDensity = "document" | "presentation";

const PRESENTATION_RECORDS_PER_PAGE = 12;

type LocatedRecord =
  | { readonly kind: "priority"; readonly card: GridPriorityCard }
  | {
      readonly kind: "row";
      readonly subsectionId: string;
      readonly column: GridColumnKey;
      readonly row: GridRow;
    };

function recordsForProduct(
  grid: SlideGridModel,
  product: GridProductCard,
): readonly LocatedRecord[] {
  const priorities = grid.priorityStrip
    .filter((card) => card.productId === product.id)
    .map((card) => ({ kind: "priority" as const, card }));
  const rows = product.subsections.flatMap((subsection) =>
    COLUMN_ORDER.flatMap((column) =>
      subsection.columns[column].map((row) => ({
        kind: "row" as const,
        subsectionId: subsection.id,
        column,
        row,
      })),
    ),
  );
  return [...priorities, ...rows];
}

function chunks<T>(values: readonly T[], limit: number): readonly T[][] {
  if (values.length === 0) return [[]];
  const count = Math.ceil(values.length / limit);
  return Array.from({ length: count }, (_, index) =>
    values.slice(index * limit, (index + 1) * limit),
  );
}

function pageSubsection(
  subsection: GridSubsection,
  records: readonly LocatedRecord[],
  isFirstProductPage: boolean,
): GridSubsection | null {
  const rows = records.filter(
    (record) => record.kind === "row" && record.subsectionId === subsection.id,
  );
  const rowsFor = (column: GridColumnKey) =>
    rows.flatMap((record) =>
      record.kind === "row" && record.column === column ? [record.row] : [],
    );
  const columns: GridSubsection["columns"] = {
    current: rowsFor("current"),
    next: rowsFor("next"),
    risks: rowsFor("risks"),
    decisions: rowsFor("decisions"),
  };
  // A recordless project subsection is context; it appears once, on the
  // product's first page, instead of repeating on every continuation.
  const statusOnly =
    isFirstProductPage &&
    subsection.kind === "project" &&
    COLUMN_ORDER.every((column) => subsection.columns[column].length === 0);
  return rows.length > 0 || statusOnly ? { ...subsection, columns } : null;
}

function pageProduct(
  product: GridProductCard,
  records: readonly LocatedRecord[],
  isFirstProductPage: boolean,
): GridProductCard {
  return {
    ...product,
    subsections: product.subsections.flatMap((subsection) => {
      const page = pageSubsection(subsection, records, isFirstProductPage);
      return page === null ? [] : [page];
    }),
  };
}

function rowsIn(records: readonly LocatedRecord[], column: GridColumnKey): readonly GridRow[] {
  return records.flatMap((record) =>
    record.kind === "row" && record.column === column ? [record.row] : [],
  );
}

interface PageRecords {
  readonly current: readonly GridRow[];
  readonly next: readonly GridRow[];
  readonly risks: readonly GridRow[];
  readonly decisions: readonly GridRow[];
  readonly priorities: readonly GridPriorityCard[];
}

function pageRecords(records: readonly LocatedRecord[]): PageRecords {
  return {
    current: rowsIn(records, "current"),
    next: rowsIn(records, "next"),
    risks: rowsIn(records, "risks"),
    decisions: rowsIn(records, "decisions"),
    priorities: records.flatMap((record) => (record.kind === "priority" ? [record.card] : [])),
  };
}

function pageProductSlide(source: SlideProduct | undefined, page: PageRecords): SlideProduct[] {
  if (source === undefined) return [];
  const visibleItemTexts = new Set([...page.current, ...page.next].map((row) => row.text));
  const itemRanks =
    source.itemRanks === undefined
      ? undefined
      : Object.fromEntries(
          Object.entries(source.itemRanks).filter(([text]) => visibleItemTexts.has(text)),
        );
  return [
    {
      ...source,
      currentItems: page.current.map((row) => row.text),
      nextItems: page.next.map((row) => row.text),
      risks: page.risks.map((row) => row.text),
      decisions: page.decisions.map((row) => row.text),
      priorities: page.priorities.map((card) => card.text),
      ...(itemRanks === undefined ? {} : { itemRanks }),
    },
  ];
}

function pageGrid(
  source: SlideGridModel,
  product: GridProductCard,
  pagedProduct: GridProductCard,
  page: PageRecords,
): SlideGridModel {
  const scored = !product.noData && product.status !== null;
  return {
    ...source,
    worstStatus: aggregateTrafficLight([
      product.status,
      ...product.subsections.map((subsection) => subsection.status),
      ...page.risks.map((risk) =>
        risk.tone === "blocked" ? ("red" as const) : ("yellow" as const),
      ),
    ]),
    counters: {
      current: page.current.length,
      risks: page.risks.length,
      priorities: page.priorities.length,
    },
    onTrack: {
      on: scored && product.status === "green" ? 1 : 0,
      total: scored ? 1 : 0,
    },
    priorityStrip: page.priorities,
    products: [pagedProduct],
  };
}

function slidePageLabel(
  productName: string,
  productPageIndex: number,
  productPageTotal: number,
  locale: AppLocale,
): string {
  if (productPageTotal === 1) return productName;
  const t = createTranslatorFor(locale, "siteSlides");
  if (productPageIndex === 0) {
    return t("pagination.firstPage", { name: productName, total: productPageTotal });
  }
  return t("pagination.continuationPage", {
    name: productName,
    page: productPageIndex + 1,
    total: productPageTotal,
  });
}

function buildPage(
  model: SectionSlideModel,
  grid: SlideGridModel,
  product: GridProductCard,
  {
    records,
    productPageIndex,
    productPageTotal,
    locale,
  }: {
    readonly records: readonly LocatedRecord[];
    readonly productPageIndex: number;
    readonly productPageTotal: number;
    readonly locale: AppLocale;
  },
): SectionSlideModel {
  const sourceProduct = model.productSlides.find((candidate) => candidate.id === product.id);
  const page = pageRecords(records);
  return {
    ...model,
    products: [product.name],
    productSlides: pageProductSlide(sourceProduct, page),
    productCount: 1,
    currentCount: page.current.length,
    nextCount: page.next.length,
    riskCount: page.risks.length,
    decisionCount: page.decisions.length,
    priorityCount: page.priorities.length,
    currentItems: page.current.map((row) => row.text),
    nextItems: page.next.map((row) => row.text),
    risks: page.risks.map((row) => row.text),
    decisions: page.decisions.map((row) => row.text),
    priorities: page.priorities.map((card) => card.text),
    pageLabel: slidePageLabel(product.name, productPageIndex, productPageTotal, locale),
    grid: pageGrid(grid, product, pageProduct(product, records, productPageIndex === 0), page),
  };
}

export function paginateSectionSlides(
  model: SectionSlideModel,
  recordsPerPage = PRESENTATION_RECORDS_PER_PAGE,
  locale: AppLocale = "en",
): SectionSlideModel[] {
  if (recordsPerPage < 1) throw new RangeError("recordsPerPage must be positive");
  const grid = model.grid;
  if (grid === undefined || grid.products.length === 0) return [model];
  const pages = grid.products.flatMap((product) => {
    const productPages = chunks(recordsForProduct(grid, product), recordsPerPage);
    return productPages.map((records, index) =>
      buildPage(model, grid, product, {
        records,
        productPageIndex: index,
        productPageTotal: productPages.length,
        locale,
      }),
    );
  });
  return pages.map((page, pageIndex) => ({
    ...page,
    pageIndex,
    pageTotal: pages.length,
  }));
}

export function slidesForDensity(
  slides: readonly SectionSlideModel[],
  density: SlideDensity,
  locale: AppLocale = "en",
): SectionSlideModel[] {
  return density === "document"
    ? [...slides]
    : slides.flatMap((slide) =>
        paginateSectionSlides(slide, PRESENTATION_RECORDS_PER_PAGE, locale),
      );
}
