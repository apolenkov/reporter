import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { weeklyProjectNote } from "../../../shared/lib/activity/activity-display";
import {
  accumulateProductSections,
  type ProductAccumulator,
} from "./product-scope/product-scoped-accumulator";
import { SHARED_PRODUCT_ID } from "./product-scoped-activity-home";
import type { SectionSlideModel } from "./section-slide-contracts";
import { buildSectionSlideModel } from "./section-slide-model/section-slide-model";
import { buildSlideRecordAttribution } from "./slide-record-attribution/slide-record-attribution";

// The shared bucket stands for no product, so it has no project row.
function productRows(accumulator: ProductAccumulator): ReportSectionReadModel["projects"] {
  if (accumulator.projectId === SHARED_PRODUCT_ID) return [];
  return [
    {
      projectId: accumulator.projectId,
      projectName: accumulator.projectName,
      note: weeklyProjectNote(accumulator.sourceSections, accumulator.projectId) || null,
      trafficLight: accumulator.trafficLight,
      ownedStages: [...accumulator.ownedStages.values()],
      stageSet: [...accumulator.ownedStages.values()],
      ownerGroupId: null,
    },
  ];
}

function productSection(accumulator: ProductAccumulator, reportId: string): ReportSectionReadModel {
  return {
    reportSectionId: `product-${accumulator.projectId}`,
    reportId,
    authorId: accumulator.projectId,
    authorName: accumulator.projectName,
    authorRole: "lead",
    version: 1,
    status: accumulator.anySubmitted && accumulator.allSubmitted ? "submitted" : "draft",
    submittedAt: accumulator.latestSubmittedAt,
    late: false,
    projects: productRows(accumulator),
    referencedProjects: [],
    items: [...accumulator.items],
    risks: [...accumulator.risks],
    decisions: [...accumulator.decisions],
    activities: [...accumulator.activities],
    reviews: [],
  };
}

function toProductSlide(
  accumulator: ProductAccumulator,
  reportId: string,
  locale: AppLocale,
): SectionSlideModel {
  const model = buildSectionSlideModel(productSection(accumulator, reportId), {
    recordAttribution: buildSlideRecordAttribution(accumulator.sourceSections),
    productStatus: { status: accumulator.trafficLight, unbackedMark: accumulator.unbackedMark },
    locale,
  });
  return {
    ...model,
    ownerName: accumulator.projectName,
    ownerRole: "product",
    products: accumulator.contributors.length > 0 ? [...accumulator.contributors] : model.products,
  };
}

export function buildProductScopedSlides(
  sections: readonly ReportSectionReadModel[],
  locale: AppLocale = "en",
): SectionSlideModel[] {
  const products = accumulateProductSections(sections, locale);
  const reportId = sections[0]?.reportId ?? SHARED_PRODUCT_ID;
  return [...products.values()].map((product) => toProductSlide(product, reportId, locale));
}
