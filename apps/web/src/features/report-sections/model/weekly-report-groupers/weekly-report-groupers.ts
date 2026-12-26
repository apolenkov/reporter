// Grouping helpers for mapWeeklyReport: re-slice weeklyReport.get sections by product.
// Decision/priority grouping lives in ./weekly-report-groupers-decisions.
import type { PortfolioProductOverview, ReportSectionReadModel } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import { initialsFromName } from "../../../../shared/lib/format/user-initials";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import type { AlarmRisk } from "../alarms/item-alarm";
import { deriveHeadItemStatus } from "../item-status/item-status";
import { sortByPriorityRank } from "../priority/priority-sort";
import { trafficToStageStatus } from "../status-overview-next-step/traffic-light";
import type {
  WeeklyProductStatus,
  WeeklyReportItem,
  WeeklyReportRisk,
} from "./weekly-report-types";

type SectionItem = ReportSectionReadModel["items"][number];
type SectionRisk = ReportSectionReadModel["risks"][number];

/** Joins stage names in one lead: the Gutter may break here but never inside a stage. */
export const STAGE_SEPARATOR = " · ";

function requireId(record: { readonly id?: string | undefined }): string {
  if (typeof record.id === "string" && record.id.length > 0) return record.id;
  throw new Error("Report record is missing id");
}

// Re-exported so the weekly-report mappers keep one import site for grouping helpers.
export { initialsFromName };

export function trafficToProductStatus(
  traffic: PortfolioProductOverview["worstStatus"],
): WeeklyProductStatus {
  const presentation = trafficToStageStatus(traffic);
  if (presentation === "on-track" || presentation === "at-risk" || presentation === "blocked") {
    return presentation;
  }
  return "empty";
}

export function statusLabelFor(
  status: WeeklyProductStatus,
  leadNames: readonly string[],
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "headReports");
  const leads =
    leadNames.length > 0 ? leadNames.map(shortNameFromName).join(", ") : t("portfolio.unassigned");
  return `${statusLabel(status, "screen", locale)} · ${leads}`;
}

// Report-wide projectId→name: section projects first, portfolio overview wins
// on conflict (Map's constructor is last-wins on duplicate keys) so
// cross-author references never render "Unknown".
export function buildProjectNameMap(
  sections: readonly ReportSectionReadModel[],
  portfolioOverview: readonly PortfolioProductOverview[],
): Map<string, string> {
  return new Map([
    ...sections.flatMap((section) =>
      [...section.projects, ...section.referencedProjects].map((project): [string, string] => [
        project.projectId,
        project.projectName,
      ]),
    ),
    ...portfolioOverview.map((overview): [string, string] => [
      overview.productId,
      overview.productName,
    ]),
  ]);
}

function alarmedStatus(
  item: SectionItem & { projectId: string },
  alarmRisks: readonly AlarmRisk[],
) {
  return deriveHeadItemStatus(
    {
      workflowStatus: item.workflowStatus,
      type: item.type,
      projectId: item.projectId,
      stageNames: item.stageNames,
    },
    alarmRisks,
  );
}

function outcomeFields(item: SectionItem) {
  return {
    ...(item.nextStepText ? { nextStepText: item.nextStepText } : {}),
    ...(item.resolution ? { resolution: item.resolution } : {}),
    ...(item.outcomeHistory?.length ? { outcomeHistory: item.outcomeHistory } : {}),
  };
}

interface ItemEntry {
  readonly item: SectionItem & { projectId: string };
  readonly section: ReportSectionReadModel;
  readonly initials: string;
  readonly alarmRisks: readonly AlarmRisk[];
}

function deriveWeeklyReportItem(
  { item, section, initials, alarmRisks }: ItemEntry,
  locale: AppLocale,
): WeeklyReportItem {
  // Stages join with one shared separator, so the Gutter can break between
  // stages but never inside a stage word.
  const stagePart = item.stageNames
    .map((name) => stageDisplayName(name, locale))
    .join(STAGE_SEPARATOR);
  const stageLead = stagePart ? `${stagePart} · ${initials}` : initials;
  return {
    id: requireId(item),
    // stageLead for print `[{stageLead}]`; accordion reads stage/owner.
    stageLead,
    stage: stagePart,
    owner: initials,
    text: item.text,
    status: alarmedStatus(item, alarmRisks),
    priorityRank: item.priorityRank ?? null,
    comments: item.comments ?? [],
    canReview: section.canReview ?? false,
    ...outcomeFields(item),
  };
}

function sectionItemEntries(section: ReportSectionReadModel): ItemEntry[] {
  const initials = initialsFromName(section.authorName);
  const alarmRisks: AlarmRisk[] = section.risks.map((risk) => ({
    productId: risk.projectId ?? "",
    stageNames: risk.stageNames,
    severity: risk.severity,
    text: risk.risk,
    impact: risk.impact,
    mitigation: risk.mitigation,
  }));
  return section.items
    .filter((item): item is SectionItem & { projectId: string } => item.projectId != null)
    .map((item) => ({ item, section, initials, alarmRisks }));
}

// Group items by projectId into { current, next }. Activity-parented rows skipped.
export function groupItemsByProject(
  sections: readonly ReportSectionReadModel[],
  locale: AppLocale = "en",
): Map<string, { current: WeeklyReportItem[]; next: WeeklyReportItem[] }> {
  const entries = sections.flatMap(sectionItemEntries);

  return new Map(
    [...Map.groupBy(entries, (entry) => entry.item.projectId)].map(([projectId, group]) => {
      const rows = (type: SectionItem["type"]) =>
        sortByPriorityRank(
          group.filter((entry) => entry.item.type === type),
          (entry) => entry.item,
        ).map((entry) => deriveWeeklyReportItem(entry, locale));
      return [projectId, { current: rows("current"), next: rows("next") }];
    }),
  );
}

function deriveWeeklyReportRisk(
  { section, risk }: { section: ReportSectionReadModel; risk: SectionRisk & { projectId: string } },
  projectNames: ReadonlyMap<string, string>,
  locale: AppLocale,
): WeeklyReportRisk {
  const t = createTranslatorFor(locale, "headReports");
  const productName = projectNames.get(risk.projectId) ?? t("portfolio.unknown");
  const text = t("portfolio.riskSummaryText", {
    risk: risk.risk,
    impact: risk.impact,
    mitigation: risk.mitigation,
  });
  const riskStages = risk.stageNames
    .map((name) => stageDisplayName(name, locale))
    .join(STAGE_SEPARATOR);
  return {
    id: requireId(risk),
    badge: riskStages ? `${productName} · ${riskStages}` : productName,
    stage: riskStages,
    owner: initialsFromName(section.authorName),
    severity: risk.severity,
    text,
    problem: risk.risk,
    impact: risk.impact,
    mitigation: risk.mitigation,
    comments: risk.comments ?? [],
    canReview: section.canReview ?? false,
  };
}

// Group risks by projectId. projectNames is REPORT-WIDE so cross-author
// references don't render "Unknown".
export function groupRisksByProject(
  sections: readonly ReportSectionReadModel[],
  projectNames: ReadonlyMap<string, string>,
  locale: AppLocale = "en",
): Map<string, WeeklyReportRisk[]> {
  const entries = sections.flatMap((section) =>
    section.risks
      .filter((risk): risk is SectionRisk & { projectId: string } => risk.projectId != null)
      .map((risk) => ({ section, risk })),
  );

  return new Map(
    [...Map.groupBy(entries, (entry) => entry.risk.projectId)].map(([projectId, group]) => [
      projectId,
      group.map((entry) => deriveWeeklyReportRisk(entry, projectNames, locale)),
    ]),
  );
}
