import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import type { SlideProduct } from "./section-slide-contracts";
import { CROSS_PRODUCT_ID, nonEmpty } from "./section-slide-model-helpers";

type ProductPredicate = (productId: string | null | undefined) => boolean;

export function itemDisplayText(
  item: ReportSectionReadModel["items"][number],
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "siteSlides");
  const text = item.text.trim();
  if (item.resolution != null) {
    return t("rows.itemWithWontDo", { text, reason: item.resolution.reason });
  }
  if (item.nextStepText?.trim()) {
    return t("rows.itemWithNext", { text, next: item.nextStepText.trim() });
  }
  return text;
}

function crossProductSlices(
  section: ReportSectionReadModel,
  isCrossProduct: ProductPredicate,
  locale: AppLocale,
) {
  const formatItem = (item: ReportSectionReadModel["items"][number]) =>
    itemDisplayText(item, locale);
  const itemTexts = (type: "current" | "next") =>
    section.items
      .filter(
        (item) =>
          item.type === type &&
          item.activityId == null &&
          isCrossProduct(item.projectId) &&
          nonEmpty(item.text),
      )
      .map(formatItem);
  const rankedItems = section.items.filter(
    (item) =>
      item.priorityRank != null &&
      item.activityId == null &&
      isCrossProduct(item.projectId) &&
      nonEmpty(item.text),
  );
  return {
    currentItems: itemTexts("current"),
    nextItems: itemTexts("next"),
    risks: section.risks
      .filter(
        (risk) => risk.activityId == null && isCrossProduct(risk.projectId) && nonEmpty(risk.risk),
      )
      .map((risk) => risk.risk.trim()),
    decisions: section.decisions
      .filter(
        (decision) =>
          decision.activityId == null &&
          isCrossProduct(decision.productId) &&
          nonEmpty(decision.text),
      )
      .map((decision) => decision.text.trim()),
    priorities: rankedItems.map(formatItem),
    itemRanks: Object.fromEntries(
      rankedItems.flatMap<readonly [string, number]>((item) =>
        item.priorityRank == null ? [] : [[formatItem(item), item.priorityRank]],
      ),
    ),
  };
}

// Null when nothing qualifies so the deck never renders an empty extra slide.
export function buildCrossProductSlide(
  section: ReportSectionReadModel,
  projectIds: ReadonlySet<string>,
  locale: AppLocale = "en",
): SlideProduct | null {
  const t = createTranslatorFor(locale, "siteSlides");
  const isCrossProduct = (productId: string | null | undefined) =>
    !productId || !projectIds.has(productId);
  const slices = crossProductSlices(section, isCrossProduct, locale);
  const slide: SlideProduct = {
    id: CROSS_PRODUCT_ID,
    name: t("subsection.crossProduct"),
    status: null,
    stages: [],
    ...slices,
  };
  const recordCount =
    slide.currentItems.length +
    slide.nextItems.length +
    slide.risks.length +
    slide.decisions.length +
    slide.priorities.length;
  return recordCount === 0 ? null : slide;
}
