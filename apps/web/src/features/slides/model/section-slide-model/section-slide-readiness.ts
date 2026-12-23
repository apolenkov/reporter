import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { SlideReadinessItem, SlideTone } from "../section-slide-contracts";
import { NEEDS_WORK_STATUS, readinessScore, statusTone } from "../section-slide-model-helpers";
import type { SectionProductProjection } from "./section-slide-product-projection";

export interface SectionSlideHealth {
  readonly blockedCount: number;
  readonly atRiskCount: number;
  readonly score: number;
  readonly tone: SlideTone;
  readonly readiness: SlideReadinessItem[];
}

function scopeReadiness(productCount: number, locale: AppLocale): SlideReadinessItem {
  const t = createTranslatorFor(locale, "siteSlides");
  return {
    id: "scope",
    label: t("readiness.scope"),
    status: productCount > 0 ? "ready" : NEEDS_WORK_STATUS,
    detail:
      productCount > 0
        ? t("readiness.countProduct", { count: productCount })
        : t("readiness.noProductScope"),
    required: true,
  };
}

function trafficReadiness(hasProjectStatuses: boolean, locale: AppLocale): SlideReadinessItem {
  const t = createTranslatorFor(locale, "siteSlides");
  return {
    id: "traffic",
    label: t("readiness.traffic"),
    status: hasProjectStatuses ? "ready" : NEEDS_WORK_STATUS,
    detail: hasProjectStatuses
      ? t("readiness.everyProductHasStatus")
      : t("readiness.addStatusToEveryProduct"),
    required: true,
  };
}

function recordReadiness({
  id,
  label,
  count,
  emptyDetail,
  locale,
}: {
  readonly id: string;
  readonly label: string;
  readonly count: number;
  readonly emptyDetail: string;
  readonly locale: AppLocale;
}): SlideReadinessItem {
  const t = createTranslatorFor(locale, "siteSlides");
  return {
    id,
    label,
    status: count > 0 ? "ready" : NEEDS_WORK_STATUS,
    detail: count > 0 ? t("readiness.countItem", { count }) : emptyDetail,
    required: true,
  };
}

function riskReadinessStatus(
  riskCount: number,
  hasRiskSignal: boolean,
): SlideReadinessItem["status"] {
  if (riskCount > 0) return "ready";
  if (hasRiskSignal) return NEEDS_WORK_STATUS;
  return "optional";
}

function riskReadinessDetail(riskCount: number, hasRiskSignal: boolean, locale: AppLocale): string {
  const t = createTranslatorFor(locale, "siteSlides");
  if (riskCount > 0) return t("readiness.countRisk", { count: riskCount });
  if (hasRiskSignal) return t("readiness.explainRiskSignal");
  return t("readiness.noActiveRiskSignal");
}

function riskReadiness(
  riskCount: number,
  hasRiskSignal: boolean,
  locale: AppLocale,
): SlideReadinessItem {
  const t = createTranslatorFor(locale, "siteSlides");
  return {
    id: "risks",
    label: t("readiness.risks"),
    status: riskReadinessStatus(riskCount, hasRiskSignal),
    detail: riskReadinessDetail(riskCount, hasRiskSignal, locale),
    required: hasRiskSignal,
  };
}

function priorityReadiness(priorityCount: number, locale: AppLocale): SlideReadinessItem {
  const t = createTranslatorFor(locale, "siteSlides");
  return {
    id: "priorities",
    label: t("readiness.priorities"),
    status: priorityCount > 0 ? "ready" : NEEDS_WORK_STATUS,
    detail:
      priorityCount > 0
        ? t("readiness.countPriority", { count: priorityCount })
        : t("readiness.addAtLeastOnePriority"),
    required: true,
  };
}

function decisionReadiness(decisionCount: number, locale: AppLocale): SlideReadinessItem {
  const t = createTranslatorFor(locale, "siteSlides");
  return {
    id: "decisions",
    label: t("readiness.decisions"),
    status: decisionCount > 0 ? "ready" : "optional",
    detail:
      decisionCount > 0
        ? t("readiness.countDecision", { count: decisionCount })
        : t("readiness.noDecisionThisPeriod"),
    required: false,
  };
}

// Count projection risk-floored status (status-risk-unification), never raw
// trafficLight — an unbacked red is not shown. Cross-product is status:null.
function statusCounts(section: ReportSectionReadModel, projection: SectionProductProjection) {
  const blockedProjectCount = projection.productSlides.filter(
    (slide) => slide.status === "red",
  ).length;
  const atRiskProjectCount = projection.productSlides.filter(
    (slide) => slide.status === "yellow",
  ).length;
  const blockedRiskCount = section.risks.filter((risk) => risk.severity === "blocked").length;
  const atRiskRiskCount = section.risks.filter((risk) => risk.severity === "at-risk").length;
  return {
    blockedCount: blockedProjectCount + blockedRiskCount,
    atRiskCount: atRiskProjectCount + atRiskRiskCount,
  };
}

function textRecordReadiness(
  projection: SectionProductProjection,
  locale: AppLocale,
): SlideReadinessItem[] {
  const t = createTranslatorFor(locale, "siteSlides");
  return [
    recordReadiness({
      id: "current",
      label: t("readiness.current"),
      count: projection.currentItems.length,
      emptyDetail: t("readiness.addAtLeastOneCurrentItem"),
      locale,
    }),
    recordReadiness({
      id: "next",
      label: t("readiness.next"),
      count: projection.nextItems.length,
      emptyDetail: t("readiness.addNextPeriodFocus"),
      locale,
    }),
  ];
}

function hasEveryProjectStatus(section: ReportSectionReadModel): boolean {
  return (
    section.projects.length > 0 &&
    section.projects.every((project) => project.trafficLight !== null)
  );
}

export function buildSectionSlideHealth(
  section: ReportSectionReadModel,
  projection: SectionProductProjection,
  locale: AppLocale = "en",
): SectionSlideHealth {
  const counts = statusCounts(section, projection);
  const hasRiskSignal = counts.blockedCount > 0 || counts.atRiskCount > 0;
  const readiness = [
    scopeReadiness(projection.products.length, locale),
    trafficReadiness(hasEveryProjectStatus(section), locale),
    ...textRecordReadiness(projection, locale),
    riskReadiness(projection.risks.length, hasRiskSignal, locale),
    priorityReadiness(projection.priorities.length, locale),
    decisionReadiness(projection.decisions.length, locale),
  ];
  const toneCounts = {
    currentCount: projection.currentItems.length,
    nextCount: projection.nextItems.length,
    riskCount: projection.risks.length,
    priorityCount: projection.priorities.length,
    ...counts,
  };
  return {
    ...counts,
    score: readinessScore(readiness),
    tone: statusTone(toneCounts),
    readiness,
  };
}
