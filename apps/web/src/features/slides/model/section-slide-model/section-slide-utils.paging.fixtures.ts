import type { ReportSectionReadModel } from "@weeklyreport/shared";

import {
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import type { CrossAuthorContentRow } from "../../../report-sections";
import type { SectionSlideModel } from "../section-slide-contracts";
import type { SlideGridModel } from "../slide-grid-authors/slide-grid-model";
import type { GridProductCard, GridSubsection } from "../slide-grid-authors/slide-grid-products";
import { COLUMN_ORDER } from "../slide-grid-authors/slide-grid-rows";

export const REPORT_ID = "11111111-1111-4111-8111-111111111111";

export const SECTION_ID = "22222222-2222-4222-8222-222222222222";

export const AUTHOR_ID = "33333333-3333-4333-8333-333333333333";

export const PRODUCT_ID = "44444444-4444-4444-8444-444444444444";

export const PRODUCT_TWO_ID = "88888888-8888-4888-8888-888888888888";

function subsectionRecordIdentities(
  productId: string,
  subsection: GridSubsection,
): readonly string[] {
  return COLUMN_ORDER.flatMap((column) =>
    subsection.columns[column].map(
      (row) => `row:${productId}:${subsection.id}:${column}:${row.id}`,
    ),
  );
}

function productRecordIdentities(
  grid: SlideGridModel,
  product: GridProductCard,
): readonly string[] {
  return [
    ...grid.priorityStrip
      .filter(
        (card): card is typeof card & { id: string } =>
          card.id !== null && card.productId === product.id,
      )
      .map((card) => `priority:${product.id}:${card.id}`),
    ...product.subsections.flatMap((subsection) =>
      subsectionRecordIdentities(product.id, subsection),
    ),
  ];
}

export function slideRecordIdentities(model: SectionSlideModel): readonly string[] {
  const grid = model.grid;
  return grid === undefined
    ? []
    : grid.products.flatMap((product) => productRecordIdentities(grid, product));
}

function coreProductRows(): NonNullable<ReportSectionFixture["projects"]> {
  return [
    {
      projectId: PRODUCT_ID,
      projectName: "Core Product",
      trafficLight: "green",
      ownedStages: [
        {
          stageId: "99999999-9999-4999-8999-999999999999",
          stageName: "Build",
          sortOrder: 2,
          status: "green",
        },
        {
          stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          stageName: "Discovery",
          sortOrder: 1,
          status: "yellow",
        },
      ],
    },
  ];
}

function deliveryItems(): NonNullable<ReportSectionFixture["items"]> {
  return [
    {
      id: "55555555-5555-4555-8555-555555555555",
      projectId: PRODUCT_ID,
      type: "current",
      text: "Closed release blockers",
      tag: "delivery",
      workflowStatus: "done",
      carriedOver: false,
      priorityRank: 1,
    },
    {
      id: "66666666-6666-4666-8666-666666666666",
      projectId: PRODUCT_ID,
      type: "next",
      text: "Prepare rollout notes",
      tag: "delivery",
      workflowStatus: "planned",
      carriedOver: false,
    },
  ];
}

export function makeSection(overrides: ReportSectionFixture = {}): ReportSectionReadModel {
  return makeReportSectionFixture({
    reportSectionId: SECTION_ID,
    reportId: REPORT_ID,
    authorId: AUTHOR_ID,
    authorName: "Alex Lead",
    projects: coreProductRows(),
    items: deliveryItems(),
    ...overrides,
  });
}

export const FOREIGN_AUTHOR_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

export function makeForeignRow(
  overrides: Partial<CrossAuthorContentRow> = {},
): CrossAuthorContentRow {
  return {
    authorId: FOREIGN_AUTHOR_ID,
    authorName: "Bria Co-owner",
    authorRole: "lead",
    items: [],
    risks: [],
    decisions: [],
    ...overrides,
  };
}
