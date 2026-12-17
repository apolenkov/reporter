import type { ActivityLiveRow } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import type { SectionSlideModel, SlideReadinessItem } from "./section-slide-contracts";
import { NEEDS_WORK_STATUS, readinessScore, statusTone } from "./section-slide-model-helpers";

function activityBaseReadiness(
  row: ActivityLiveRow,
  hasSection: boolean,
  hasContent: boolean,
  locale: AppLocale,
): readonly SlideReadinessItem[] {
  const t = createTranslatorFor(locale, "siteSlides");
  return [
    {
      id: "scope",
      label: t("readiness.scope"),
      status: hasSection ? "ready" : NEEDS_WORK_STATUS,
      detail: hasSection ? t("readiness.sectionExists") : t("readiness.sectionNotCreated"),
      required: true,
    },
    {
      id: "traffic",
      label: t("readiness.traffic"),
      status: hasSection ? NEEDS_WORK_STATUS : "optional",
      detail: hasSection ? t("readiness.reviewProductStatuses") : t("readiness.waitingForSection"),
      required: hasSection,
    },
    {
      id: "current",
      label: t("readiness.current"),
      status: row.itemCount > 0 ? "ready" : NEEDS_WORK_STATUS,
      detail:
        row.itemCount > 0
          ? t("readiness.countItem", { count: row.itemCount })
          : t("readiness.noCurrentItemsYet"),
      required: true,
    },
    {
      id: "next",
      label: t("readiness.next"),
      status: hasContent ? NEEDS_WORK_STATUS : "optional",
      detail: hasContent ? t("readiness.addNextPeriodFocus") : t("readiness.waitingForContent"),
      required: hasContent,
    },
  ];
}

function activityRecordReadiness(
  row: ActivityLiveRow,
  locale: AppLocale,
): readonly SlideReadinessItem[] {
  const t = createTranslatorFor(locale, "siteSlides");
  return [
    {
      id: "risks",
      label: t("readiness.risks"),
      status: row.riskCount > 0 ? "ready" : "optional",
      detail:
        row.riskCount > 0
          ? t("readiness.countRisk", { count: row.riskCount })
          : t("readiness.noRisksRaised"),
      required: false,
    },
    {
      id: "priorities",
      label: t("readiness.priorities"),
      status: row.priorityCount > 0 ? "ready" : NEEDS_WORK_STATUS,
      detail:
        row.priorityCount > 0
          ? t("readiness.countPriority", { count: row.priorityCount })
          : t("readiness.noPrioritiesYet"),
      required: true,
    },
    {
      id: "decisions",
      label: t("readiness.decisions"),
      status: row.decisionCount > 0 ? "ready" : "optional",
      detail:
        row.decisionCount > 0
          ? t("readiness.countDecision", { count: row.decisionCount })
          : t("readiness.noDecisionThisPeriod"),
      required: false,
    },
  ];
}

export function buildActivitySlideModel(
  row: ActivityLiveRow,
  locale: AppLocale = "en",
): SectionSlideModel {
  const hasSection = row.reportSectionId !== null;
  const hasContent =
    row.itemCount > 0 || row.riskCount > 0 || row.decisionCount > 0 || row.priorityCount > 0;
  const readiness = [
    ...activityBaseReadiness(row, hasSection, hasContent, locale),
    ...activityRecordReadiness(row, locale),
  ];
  const counts = {
    currentCount: row.itemCount,
    nextCount: 0,
    riskCount: row.riskCount,
    priorityCount: row.priorityCount,
    blockedCount: 0,
    atRiskCount: row.riskCount,
  };
  return {
    id: row.reportSectionId ?? row.leadId,
    ownerId: row.leadId,
    ownerName: shortNameFromName(row.leadName),
    ownerRole: "lead",
    status: row.status,
    submittedAt: row.submittedAt,
    products: [],
    productSlides: [],
    productCount: 0,
    ...counts,
    decisionCount: row.decisionCount,
    score: readinessScore(readiness),
    tone: statusTone(counts),
    readiness,
    currentItems: [],
    nextItems: [],
    risks: [],
    decisions: [],
    priorities: [],
  };
}
