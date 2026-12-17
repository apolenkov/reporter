import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { aggregateTrafficLight } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { deriveEffectiveStageStatus } from "../../../../shared/lib/status/stage-status";
import {
  riskCoversStage,
  stageStatusToTraffic,
  trafficToStageStatus,
} from "../../../report-sections";
import type { SlideProduct, SlideStage, SlideStageStatus } from "../section-slide-contracts";
import { buildCrossProductSlide, itemDisplayText } from "../section-slide-cross-product";
import { nonEmpty, unique } from "../section-slide-model-helpers";

type SectionProject = ReportSectionReadModel["projects"][number];
type SectionItem = ReportSectionReadModel["items"][number];
type SectionRisk = ReportSectionReadModel["risks"][number];
type SectionDecision = ReportSectionReadModel["decisions"][number];

interface SectionRecordSummary {
  readonly currentItems: string[];
  readonly nextItems: string[];
  readonly risks: string[];
  readonly decisions: string[];
  readonly priorities: string[];
}

export interface SectionProductProjection extends SectionRecordSummary {
  readonly products: string[];
  readonly productSlides: SlideProduct[];
}

function itemTexts(
  section: ReportSectionReadModel,
  predicate: (item: SectionItem) => boolean,
  locale: AppLocale,
): string[] {
  return section.items
    .filter((item) => predicate(item) && nonEmpty(item.text))
    .map((item) => itemDisplayText(item, locale));
}

function riskTexts(
  section: ReportSectionReadModel,
  predicate: (risk: SectionRisk) => boolean,
): string[] {
  return section.risks
    .filter((risk) => predicate(risk) && nonEmpty(risk.risk))
    .map((risk) => risk.risk.trim());
}

function decisionTexts(
  section: ReportSectionReadModel,
  predicate: (decision: SectionDecision) => boolean,
): string[] {
  return section.decisions
    .filter((decision) => predicate(decision) && nonEmpty(decision.text))
    .map((decision) => decision.text.trim());
}

function floorSlideStageStatus(
  status: SlideStageStatus,
  projectRisks: readonly ReportSectionReadModel["risks"][number][],
  stageName: string,
): SlideStageStatus {
  const covering = projectRisks.filter(
    (risk) => nonEmpty(risk.risk) && riskCoversStage(risk, stageName),
  );
  return stageStatusToTraffic(deriveEffectiveStageStatus(trafficToStageStatus(status), covering));
}

function priorityRanks(
  section: ReportSectionReadModel,
  projectId: string,
  locale: AppLocale,
): Readonly<Record<string, number>> {
  return Object.fromEntries(
    section.items.flatMap<readonly [string, number]>((item) => {
      const rank = item.priorityRank;
      return item.projectId === projectId && rank != null && nonEmpty(item.text)
        ? [[itemDisplayText(item, locale), rank]]
        : [];
    }),
  );
}

function recordSlices(
  section: ReportSectionReadModel,
  projectId: string,
  locale: AppLocale,
): Omit<SlideProduct, "id" | "name" | "status" | "stages"> {
  return {
    currentItems: itemTexts(
      section,
      (item) => item.projectId === projectId && item.type === "current",
      locale,
    ),
    nextItems: itemTexts(
      section,
      (item) => item.projectId === projectId && item.type === "next",
      locale,
    ),
    risks: riskTexts(section, (risk) => risk.projectId === projectId),
    decisions: decisionTexts(section, (decision) => decision.productId === projectId),
    priorities: itemTexts(
      section,
      (item) => item.projectId === projectId && item.priorityRank != null,
      locale,
    ),
    itemRanks: priorityRanks(section, projectId, locale),
  };
}

function buildProductSlide(
  section: ReportSectionReadModel,
  project: SectionProject,
  locale: AppLocale,
): SlideProduct {
  const projectRisks = section.risks.filter((risk) => risk.projectId === project.projectId);
  const stages: SlideStage[] = [...project.ownedStages]
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((stage) => ({
      id: stage.stageId,
      name: stage.stageName,
      status: floorSlideStageStatus(stage.status ?? null, projectRisks, stage.stageName),
    }));
  return {
    id: project.projectId,
    name: project.projectName,
    status: aggregateTrafficLight(stages.map((stage) => stage.status)),
    stages,
    ...recordSlices(section, project.projectId, locale),
  };
}

function buildSectionRecordSummary(
  section: ReportSectionReadModel,
  locale: AppLocale,
): SectionRecordSummary {
  return {
    currentItems: itemTexts(section, (item) => item.type === "current", locale),
    nextItems: itemTexts(section, (item) => item.type === "next", locale),
    risks: riskTexts(section, () => true),
    decisions: decisionTexts(section, () => true),
    priorities: itemTexts(section, (item) => item.priorityRank != null, locale),
  };
}

export function buildSectionProductProjection(
  section: ReportSectionReadModel,
  locale: AppLocale = "en",
): SectionProductProjection {
  const projectRows = section.projects.filter(
    (project, index, rows) =>
      rows.findIndex((candidate) => candidate.projectId === project.projectId) === index,
  );
  const projectIds = new Set(projectRows.map((project) => project.projectId));
  const crossProduct = buildCrossProductSlide(section, projectIds, locale);
  const productSlides = projectRows.map((project) => buildProductSlide(section, project, locale));
  return {
    ...buildSectionRecordSummary(section, locale),
    products: unique(projectRows.map((project) => project.projectName)),
    productSlides: crossProduct === null ? productSlides : [...productSlides, crossProduct],
  };
}
