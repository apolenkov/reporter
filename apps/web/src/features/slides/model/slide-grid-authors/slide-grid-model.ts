import type { ReportSectionReadModel, UnbackedMark } from "@weeklyreport/shared";
import { aggregateTrafficLight } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { CrossAuthorContentRow } from "../../../report-sections";
import type { SlideRecordAttribution } from "../slide-record-attribution/slide-record-attribution";
import { buildAuthorRoster } from "./slide-grid-authors";
import { activityHomeProduct, collectCells } from "./slide-grid-cells";
import { buildForeignRows } from "./slide-grid-foreign";
import { buildPriorityStrip, type GridPriorityCard } from "./slide-grid-priority";
import {
  buildProductSubsections,
  deriveProductCards,
  type GridProductCard,
} from "./slide-grid-products";
import {
  COLUMN_ORDER,
  type GridAuthor,
  type GridTone,
  ROW_TONE_ORDER,
  type SlideTrafficStatus,
  sortStageNames,
} from "./slide-grid-rows";

export type { GridPriorityCard } from "./slide-grid-priority";
export type {
  GridAuthor,
  GridColumnKey,
  GridRow,
  GridRowEditableRef,
  GridTone,
} from "./slide-grid-rows";

// Shared is a pseudo-card for cross-product content; product scoping excludes
// this id from product chips.
export const SHARED_CARD_ID = "cross-product";
export const sharedCardName = (locale: AppLocale = "en"): string =>
  createTranslatorFor(locale, "siteSlides")("subsection.sharedContext");

export interface SlideGridModel {
  // Legend order is owner first, then foreign authors by name.
  readonly authors: readonly GridAuthor[];
  // Mine already identifies the selected owner in the slide header.
  readonly showOwnerMarks: boolean;
  readonly worstStatus: SlideTrafficStatus;
  readonly counters: {
    readonly current: number;
    readonly risks: number;
    readonly priorities: number;
  };
  // On-track counts only real product cards with data and a status.
  readonly onTrack: { readonly on: number; readonly total: number };
  readonly priorityStrip: readonly GridPriorityCard[];
  readonly products: readonly GridProductCard[];
}

export interface SlideGridInput {
  readonly recordAttribution?: SlideRecordAttribution | undefined;
  readonly section: ReportSectionReadModel;
  // Optional server/model-computed risk floors for product statuses.
  readonly productStatuses?: ReadonlyMap<string, SlideTrafficStatus>;
  readonly productMarks?: ReadonlyMap<string, UnbackedMark | null>;
  // Everyone-mode rows retain co-owner identity; they are never anonymized.
  readonly foreign?: readonly CrossAuthorContentRow[];
  // Mine already names the selected owner in the slide header.
  readonly showOwnerBadges?: boolean;
  readonly locale?: AppLocale;
}

function uniqueProducts(
  projects: ReportSectionReadModel["projects"],
): ReportSectionReadModel["projects"] {
  // First occurrence wins, so a duplicated product keeps the entry the rest of
  // the model already references. Section product lists are a handful of rows.
  return projects.filter(
    (project, index) =>
      projects.findIndex((candidate) => candidate.projectId === project.projectId) === index,
  );
}

interface ProductLookup {
  readonly realProducts: ReportSectionReadModel["projects"];
  readonly knownProductIds: ReadonlySet<string>;
  readonly productNameById: ReadonlyMap<string, string>;
}

function deriveProductLookup(
  section: ReportSectionReadModel,
  resolvedSharedCardName: string,
): ProductLookup {
  const realProducts = uniqueProducts(section.projects);
  const knownProductIds = new Set(realProducts.map((p) => p.projectId));
  const productNameById = new Map<string, string>([
    ...realProducts.map((p) => [p.projectId, p.projectName] as readonly [string, string]),
    [SHARED_CARD_ID, resolvedSharedCardName],
    ...section.referencedProjects.map(
      (p) => [p.projectId, p.projectName] as readonly [string, string],
    ),
  ]);
  return { realProducts, knownProductIds, productNameById };
}

function buildActivityHomeById(
  section: ReportSectionReadModel,
  knownProductIds: ReadonlySet<string>,
): ReadonlyMap<string, string> {
  return new Map(
    section.activities.map((activity) => [
      activity.activityId,
      activityHomeProduct(activity.linkedProducts, knownProductIds, SHARED_CARD_ID),
    ]),
  );
}

type HeaderSummary = Pick<SlideGridModel, "counters" | "onTrack" | "worstStatus">;

// On-track totals use real products; counters and urgency include visible
// rows from the Shared card, and urgency reads activity statuses like Report
// health does.
function buildHeaderSummary(
  realCards: readonly GridProductCard[],
  products: readonly GridProductCard[],
  priorityStrip: readonly GridPriorityCard[],
): HeaderSummary {
  const scored = realCards.filter((card) => !card.noData && card.status != null);
  const allColumns = products.flatMap((card) =>
    card.subsections.map((subsection) => subsection.columns),
  );
  return {
    worstStatus: aggregateTrafficLight([
      ...realCards.map((card) => card.status),
      ...products.flatMap((card) => card.subsections.map((subsection) => subsection.status)),
      ...allColumns.flatMap((columns) =>
        columns.risks.map((risk) =>
          risk.tone === "blocked" ? ("red" as const) : ("yellow" as const),
        ),
      ),
    ]),
    counters: {
      current: allColumns.reduce((sum, c) => sum + c.current.length, 0),
      risks: allColumns.reduce((sum, c) => sum + c.risks.length, 0),
      priorities: priorityStrip.length,
    },
    onTrack: {
      on: scored.filter((card) => card.status === "green").length,
      total: scored.length,
    },
  };
}

interface SectionLayout extends ProductLookup {
  readonly input: SlideGridInput;
  readonly locale: AppLocale;
  readonly sharedName: string;
  readonly authors: readonly GridAuthor[];
  readonly owner: ReturnType<typeof buildAuthorRoster>["owner"];
  readonly activityHomeById: ReadonlyMap<string, string>;
}

function buildSectionLayout(input: SlideGridInput): SectionLayout {
  const { section, foreign = [], locale = "en" } = input;
  const sharedName = sharedCardName(locale);
  const roster = buildAuthorRoster(section, foreign);
  const authors = input.recordAttribution?.authors ?? roster.authors;
  const lookup = deriveProductLookup(section, sharedName);
  const activityHomeById = buildActivityHomeById(section, lookup.knownProductIds);
  return {
    ...lookup,
    input,
    locale,
    sharedName,
    authors,
    owner: roster.owner,
    activityHomeById,
  };
}

function buildCards(layout: SectionLayout) {
  const { input, locale, knownProductIds, activityHomeById } = layout;
  const { section, foreign = [] } = input;
  const authorOrder = new Map(layout.authors.map((author, index) => [author.id, index]));
  const cells = collectCells({
    section,
    owner: layout.owner,
    recordAttribution: input.recordAttribution,
    foreignRows: buildForeignRows(foreign, locale),
    knownProductIds,
    sharedCardId: SHARED_CARD_ID,
    locale,
  });
  const subsectionsByProduct = buildProductSubsections({
    section,
    ...cells,
    activityHomeById,
    authorOrder,
    sharedCardId: SHARED_CARD_ID,
    locale,
  });
  return deriveProductCards({
    realProducts: layout.realProducts,
    subsectionsByProduct,
    productStatuses: input.productStatuses ?? new Map<string, SlideTrafficStatus>(),
    productMarks: input.productMarks,
    sharedCardId: SHARED_CARD_ID,
    sharedCardName: layout.sharedName,
  });
}

// Own rows carry the section author; Everyone-mode foreign rows keep real author identity.
export function buildSlideGridModel(input: SlideGridInput): SlideGridModel {
  const layout = buildSectionLayout(input);
  const { realCards, products } = buildCards(layout);
  const priorityStrip = buildPriorityStrip({
    section: input.section,
    recordAttribution: input.recordAttribution,
    knownProductIds: layout.knownProductIds,
    productNameById: layout.productNameById,
    activityHomeById: layout.activityHomeById,
    sharedCardId: SHARED_CARD_ID,
    sharedCardName: layout.sharedName,
  });

  return {
    authors: layout.authors,
    showOwnerMarks: input.showOwnerBadges !== false,
    priorityStrip,
    products,
    ...buildHeaderSummary(realCards, products, priorityStrip),
  };
}

// Unique stage names present on the slide, in canonical pipeline order —
// feeds the footer stage legend.
export function collectStageNames(model: SlideGridModel): readonly string[] {
  const names = model.products
    .flatMap((card) => card.subsections)
    .flatMap((subsection) => [
      ...subsection.columns.current,
      ...subsection.columns.next,
      ...subsection.columns.risks,
      ...subsection.columns.decisions,
    ])
    .flatMap((row) => row.stageNames);
  return sortStageNames([...new Set(names)]);
}

// Row status tones present on the slide, in stable legend order.
export function collectRowTones(model: SlideGridModel): readonly GridTone[] {
  const present = new Set(
    model.products
      .flatMap((card) => card.subsections)
      .flatMap((subsection) =>
        COLUMN_ORDER.flatMap((column) => subsection.columns[column].map((row) => row.tone)),
      ),
  );
  return ROW_TONE_ORDER.filter((tone) => present.has(tone));
}
