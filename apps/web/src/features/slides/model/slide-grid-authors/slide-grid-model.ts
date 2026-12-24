import type { ReportSectionReadModel, UnbackedMark } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { CrossAuthorContentRow } from "../../../report-sections";
import type { SlideRecordAttribution } from "../slide-record-attribution/slide-record-attribution";
import { buildAuthorRoster } from "./slide-grid-authors";
import { activityHomeProduct, collectCells } from "./slide-grid-cells";
import { buildForeignRows } from "./slide-grid-foreign";
import {
  buildProductSubsections,
  deriveProductCards,
  type GridProductCard,
} from "./slide-grid-products";
import type { GridAuthor, SlideTrafficStatus } from "./slide-grid-rows";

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
  // Owner first, then foreign authors by name.
  readonly authors: readonly GridAuthor[];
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
}

function deriveProductLookup(section: ReportSectionReadModel): ProductLookup {
  const realProducts = uniqueProducts(section.projects);
  const knownProductIds = new Set(realProducts.map((p) => p.projectId));
  return { realProducts, knownProductIds };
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
  const lookup = deriveProductLookup(section);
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
  return { authors: layout.authors, products: buildCards(layout) };
}
