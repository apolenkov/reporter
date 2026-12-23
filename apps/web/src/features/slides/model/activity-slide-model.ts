import type { ActivityLiveRow } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import type { SectionSlideModel, SlideReadinessItem } from "./section-slide-contracts";
import { NEEDS_WORK_STATUS, readinessScore, statusTone } from "./section-slide-model-helpers";

type SlidesTranslator = ReturnType<typeof createTranslatorFor<"siteSlides">>;

function sectionReadiness(t: SlidesTranslator, hasSection: boolean): SlideReadinessItem[] {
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
  ];
}

function currentReadiness(t: SlidesTranslator, { itemCount }: ActivityLiveRow): SlideReadinessItem {
  const hasItems = itemCount > 0;
  return {
    id: "current",
    label: t("readiness.current"),
    status: hasItems ? "ready" : NEEDS_WORK_STATUS,
    detail: hasItems
      ? t("readiness.countItem", { count: itemCount })
      : t("readiness.noCurrentItemsYet"),
    required: true,
  };
}

function nextReadiness(t: SlidesTranslator, hasContent: boolean): SlideReadinessItem {
  return {
    id: "next",
    label: t("readiness.next"),
    status: hasContent ? NEEDS_WORK_STATUS : "optional",
    detail: hasContent ? t("readiness.addNextPeriodFocus") : t("readiness.waitingForContent"),
    required: hasContent,
  };
}

function riskReadiness(t: SlidesTranslator, { riskCount }: ActivityLiveRow): SlideReadinessItem {
  const hasRisks = riskCount > 0;
  return {
    id: "risks",
    label: t("readiness.risks"),
    status: hasRisks ? "ready" : "optional",
    detail: hasRisks
      ? t("readiness.countRisk", { count: riskCount })
      : t("readiness.noRisksRaised"),
    required: false,
  };
}

function priorityReadiness(
  t: SlidesTranslator,
  { priorityCount }: ActivityLiveRow,
): SlideReadinessItem {
  const hasPriorities = priorityCount > 0;
  return {
    id: "priorities",
    label: t("readiness.priorities"),
    status: hasPriorities ? "ready" : NEEDS_WORK_STATUS,
    detail: hasPriorities
      ? t("readiness.countPriority", { count: priorityCount })
      : t("readiness.noPrioritiesYet"),
    required: true,
  };
}

function decisionReadiness(
  t: SlidesTranslator,
  { decisionCount }: ActivityLiveRow,
): SlideReadinessItem {
  const hasDecisions = decisionCount > 0;
  return {
    id: "decisions",
    label: t("readiness.decisions"),
    status: hasDecisions ? "ready" : "optional",
    detail: hasDecisions
      ? t("readiness.countDecision", { count: decisionCount })
      : t("readiness.noDecisionThisPeriod"),
    required: false,
  };
}

function activityReadiness(row: ActivityLiveRow, locale: AppLocale): SlideReadinessItem[] {
  const t = createTranslatorFor(locale, "siteSlides");
  const hasSection = row.reportSectionId !== null;
  const hasContent =
    row.itemCount > 0 || row.riskCount > 0 || row.decisionCount > 0 || row.priorityCount > 0;
  return [
    ...sectionReadiness(t, hasSection),
    currentReadiness(t, row),
    nextReadiness(t, hasContent),
    riskReadiness(t, row),
    priorityReadiness(t, row),
    decisionReadiness(t, row),
  ];
}

// An activity row carries counts only, so every record list stays empty.
function emptyRecordLists() {
  return {
    products: [],
    productSlides: [],
    currentItems: [],
    nextItems: [],
    risks: [],
    decisions: [],
    priorities: [],
  };
}

export function buildActivitySlideModel(
  row: ActivityLiveRow,
  locale: AppLocale = "en",
): SectionSlideModel {
  const readiness = activityReadiness(row, locale);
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
    productCount: 0,
    ...counts,
    decisionCount: row.decisionCount,
    score: readinessScore(readiness),
    tone: statusTone(counts),
    readiness,
    ...emptyRecordLists(),
  };
}
