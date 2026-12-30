import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { alarmingRisks, productStatusIn, stageStatusIn } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { activityDisplayTitle } from "../../../../shared/lib/activity/activity-display";
import { riskCoversStage } from "../../../report-sections";
import type { SlideProduct, SlideStage } from "../section-slide-contracts";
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
): Omit<SlideProduct, "id" | "name" | "status" | "unbackedMark" | "stages"> {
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

interface ProductSlideContext {
  readonly locale: AppLocale;
  readonly known: Pick<SlideProduct, "status" | "unbackedMark"> | undefined;
}

function buildProductSlide(
  section: ReportSectionReadModel,
  project: SectionProject,
  { locale, known }: ProductSlideContext,
): SlideProduct {
  const projectRisks = alarmingRisks(project.projectId, section.risks);
  const stages: SlideStage[] = [...project.ownedStages]
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((stage) => ({
      id: stage.stageId,
      name: stage.stageName,
      status: stageStatusIn(
        stage,
        projectRisks.filter((risk) => riskCoversStage(risk, stage.stageName)),
      ),
    }));
  return {
    id: project.projectId,
    name: activityDisplayTitle({
      activityName: project.projectName,
      titleOverride: project.titleOverride,
    }),
    ...(known ?? productStatusIn(section, project)),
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
  productStatus?: Pick<SlideProduct, "status" | "unbackedMark">,
): SectionProductProjection {
  const projectRows = section.projects.filter(
    (project, index, rows) =>
      rows.findIndex((candidate) => candidate.projectId === project.projectId) === index,
  );
  const projectIds = new Set(projectRows.map((project) => project.projectId));
  const crossProduct = buildCrossProductSlide(section, projectIds, locale);
  const productSlides = projectRows.map((project) =>
    buildProductSlide(section, project, { locale, known: productStatus }),
  );
  return {
    ...buildSectionRecordSummary(section, locale),
    products: unique(
      projectRows.map((project) =>
        activityDisplayTitle({
          activityName: project.projectName,
          titleOverride: project.titleOverride,
        }),
      ),
    ),
    productSlides: crossProduct === null ? productSlides : [...productSlides, crossProduct],
  };
}
