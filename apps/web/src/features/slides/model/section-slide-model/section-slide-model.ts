import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import type { CrossAuthorContentRow } from "../../../report-sections";
import type { SectionSlideModel, SlideProduct } from "../section-slide-contracts";
import { applyForeignProductHealth } from "../section-slide-foreign";
import { buildSlideGridModel } from "../slide-grid-authors/slide-grid-model";
import type { SlideRecordAttribution } from "../slide-record-attribution/slide-record-attribution";
import { buildSectionProductProjection } from "./section-slide-product-projection";
import { buildSectionSlideHealth } from "./section-slide-readiness";

interface BuildSectionSlideOptions {
  readonly recordAttribution?: SlideRecordAttribution | undefined;
  // Product-scope slides: the status already folded from the source sections.
  readonly productStatus?: Pick<SlideProduct, "status" | "unbackedMark">;
  readonly foreign?: readonly CrossAuthorContentRow[];
  readonly foreignHealth?: Parameters<typeof applyForeignProductHealth>[1];
  readonly showOwnerBadges?: boolean;
  readonly locale?: AppLocale;
}

export function buildSectionSlideModel(
  section: ReportSectionReadModel,
  options?: BuildSectionSlideOptions,
): SectionSlideModel {
  const locale = options?.locale ?? "en";
  const projection = buildSectionProductProjection(section, locale, options?.productStatus);
  const productSlides =
    options?.foreignHealth === undefined || options.foreignHealth.length === 0
      ? projection.productSlides
      : applyForeignProductHealth(projection.productSlides, options.foreignHealth);
  const health = buildSectionSlideHealth(section, projection, locale);
  const counts = {
    productCount: projection.products.length,
    currentCount: projection.currentItems.length,
    nextCount: projection.nextItems.length,
    riskCount: projection.risks.length,
    decisionCount: projection.decisions.length,
    priorityCount: projection.priorities.length,
  };
  return {
    id: section.reportSectionId,
    ownerId: section.authorId,
    ownerName: shortNameFromName(section.authorName),
    ownerRole: section.authorRole,
    status: section.status,
    submittedAt: section.submittedAt,
    products: projection.products,
    productSlides,
    ...counts,
    ...health,
    currentItems: projection.currentItems,
    nextItems: projection.nextItems,
    risks: projection.risks,
    decisions: projection.decisions,
    priorities: projection.priorities,
    grid: buildSlideGridModel({
      section,
      recordAttribution: options?.recordAttribution,
      productStatuses: new Map(productSlides.map((product) => [product.id, product.status])),
      productMarks: new Map(
        productSlides.map((product) => [product.id, product.unbackedMark ?? null]),
      ),
      locale,
      ...(options?.foreign === undefined ? {} : { foreign: options.foreign }),
      ...(options?.showOwnerBadges === undefined
        ? {}
        : { showOwnerBadges: options.showOwnerBadges }),
    }),
  };
}
