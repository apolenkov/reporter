import type {
  MyHistoryEntry,
  ReportSectionReadModel,
  RiskSeverity,
  TrafficLightStatus,
} from "@weeklyreport/shared";
import { deriveStageStatus, shortNameFromName, STAGE_NAMES } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import {
  formatPeriodRange,
  formatPeriodRangeWithYear,
  formatWeekLabel,
} from "../../../../shared/lib/format/format-date";
import { hasCompleteRiskDetails } from "../alarms/risk-completeness";
import { isUnstagedProject } from "../stage-ownership/stage-ownership";
import { riskCoversStage } from "../stage-ownership/stage-tags";
import { trafficToStageStatus } from "../status-overview-next-step/traffic-light";
import type { Product, ReportPeriod, StageAssignment } from "../status-overview-next-step/types";

type LeadStageAssignment = StageAssignment;
export type LeadProduct = Product;
export type LeadReportPeriod = ReportPeriod;

// Stage names use the shared canonical list so dialogs, storage, and pipeline
// rendering cannot drift. Short labels are display-only and are never stored.

// Restrict stage choices to canonical names owned by the lead; an omitted
// project unions assignments across all projects.
export function ownedStagesForProject(
  section: ReportSectionReadModel,
  projectId: string | undefined,
): string[] {
  const projects = projectId
    ? section.projects.filter((p) => p.projectId === projectId)
    : section.projects;
  const rawOwned = new Set(
    projects.flatMap((project) => project.ownedStages.map((stage) => stage.stageName)),
  );
  return STAGE_NAMES.filter((canonical) => rawOwned.has(canonical));
}

interface OwnedStageInput {
  stageName: string;
  status?: TrafficLightStatus | null | undefined;
}
interface StageRisk {
  stageNames?: readonly string[] | undefined;
  severity: RiskSeverity;
  impact: string | null;
  mitigation: string | null;
}

/** Shared inputs of one stage grid: who owns the rows and which risks cover them. */
interface StageGridContext {
  ownerLabel: string;
  risks: readonly StageRisk[];
}

// Preserve raw empty for untouched stages; only covered stages derive a risk
// floor, keeping chip display and completeness semantics distinct.
function deriveOwnedStageRow(
  stageName: string,
  ownedStage: OwnedStageInput,
  context: StageGridContext,
): LeadStageAssignment {
  return {
    stageName,
    status:
      ownedStage.status == null
        ? "empty"
        : trafficToStageStatus(
            deriveStageStatus(
              ownedStage.status,
              context.risks.filter(
                (r) => hasCompleteRiskDetails(r) && riskCoversStage(r, stageName),
              ),
            ),
          ),
    ownership: "mine" as const,
    // Stage owner labels render the short form (surname + initials); the full name
    // is reserved for the top user badge. Avatar chips keep 2-letter initials.
    assignee: shortNameFromName(context.ownerLabel),
    // Completeness counts only risks that explicitly name the stage.
    coveredByOwnRisk: context.risks.some(
      (r) =>
        Array.isArray(r.stageNames) && r.stageNames.length > 0 && riskCoversStage(r, stageName),
    ),
  };
}

function buildStageGrid(
  ownedStages: readonly OwnedStageInput[],
  stageSet: readonly { stageName: string }[],
  context: StageGridContext,
): LeadStageAssignment[] {
  // The product stage set provides the pipeline grid; a lead-owned assignment
  // always belongs to that current grid as well.
  const inStageSet = (stageName: string): boolean =>
    stageSet.some((stage) => stage.stageName === stageName) ||
    ownedStages.some((stage) => stage.stageName === stageName);
  return STAGE_NAMES.filter(inStageSet).map((stageName) => {
    const ownedStage = ownedStages.find((stage) => stage.stageName === stageName) ?? null;
    if (ownedStage) {
      return deriveOwnedStageRow(stageName, ownedStage, context);
    }
    // A stage assigned to another lead is read-only. Everyone mode resolves
    // its assignee and status; Mine mode removes it with the visibility filter.
    return {
      stageName,
      status: "empty" as const,
      ownership: "locked" as const,
      assignee: null,
    };
  });
}

// Derive grid membership from the admin-owned stageSet; owned rows are
// editable and other assigned rows stay locked instead of becoming vacant.
export function mapLeadProducts(section: ReportSectionReadModel): LeadProduct[] {
  return section.projects.map((p) => {
    const ownedStages = p.ownedStages;
    const overallStatus = trafficToStageStatus(p.trafficLight);
    // Touched stages apply the risk floor; untouched stages keep the raw empty
    // state so display severity and form completeness remain distinct.
    const coveringRisks = section.risks.filter(
      (r) => r.projectId === p.projectId && r.risk.trim().length > 0 && r.stageNames.length > 0,
    );
    return {
      id: p.projectId,
      ...(isUnstagedProject(section.projects, p.projectId) && { unstaged: true }),
      name: p.projectName,
      overallStatus,
      stages: buildStageGrid(ownedStages, p.stageSet, {
        ownerLabel: section.authorName,
        risks: coveringRisks,
      }),
    };
  });
}

// Sort by period date, mark the active report, and preserve server-provided counts.
export function mapLeadPeriods(
  history: readonly MyHistoryEntry[],
  activeReportId: string | null,
  locale: AppLocale = "en",
): LeadReportPeriod[] {
  return [...history]
    .sort((a, b) => b.periodStart.getTime() - a.periodStart.getTime())
    .map((e) => ({
      id: e.reportId,
      periodStart: e.periodStart,
      sourceSectionId: e.sectionId,
      weekLabel: formatWeekLabel(e.periodStart, locale),
      dateRange: formatPeriodRangeWithYear(e.periodStart, e.periodEnd, locale),
      shortDateRange: formatPeriodRange(e.periodStart, e.periodEnd, locale),
      isCurrent: activeReportId !== null && e.reportId === activeReportId,
      isSubmitted: e.sectionStatus === "submitted",
      archived: e.archived ?? false,
      itemCount: e.itemCount,
      riskCount: e.riskCount,
      productCount: e.productCount,
      retainedDraftCount: e.retainedDrafts
        ? e.retainedDrafts.risks + e.retainedDrafts.decisions
        : undefined,
    }));
}
