import type {
  LeadVelocityOutput,
  PeriodComparisonOutput,
  TrafficLightCell,
  TrafficLightHistoryOutput,
} from "@weeklyreport/shared";

import {
  collectProjectNames,
  type ComparisonCell,
  countOpenRisks,
  statusForProject,
  UNKNOWN_CELL,
} from "../analytics-period-math.js";
import { countNewRisks, newRisksByPeriod } from "./new-risks.js";
import { analyticsPeriod, type AnalyticsReport } from "./published-report.js";

export function onlyLeadSections(
  reports: readonly AnalyticsReport[],
  leadId: string | undefined,
): AnalyticsReport[] {
  return reports.map((report) => ({
    ...report,
    sections: report.sections.filter(
      (section) => leadId === undefined || section.authorId === leadId,
    ),
  }));
}

export function trafficLightGrid(
  reports: AnalyticsReport[],
  projectId: string | undefined,
): TrafficLightHistoryOutput {
  const periods = reports.map((report) => analyticsPeriod(report, projectId));
  const openRisks = reports.map((report) => countOpenRisks(report, projectId));

  const newRisks = newRisksByPeriod(reports, projectId);

  const projectMap = collectProjectNames(reports, projectId);

  const rows = Array.from(projectMap.entries()).map(([rowProjectId, projectName]) => {
    const statuses: TrafficLightCell[] = reports.map((report) =>
      statusForProject([report], rowProjectId),
    );
    const riskCounts = reports.map((report) => countOpenRisks(report, rowProjectId));
    const newRiskCounts = countNewRisks(newRisks, (risk) => risk.projectId === rowProjectId);
    return { projectId: rowProjectId, projectName, statuses, riskCounts, newRiskCounts };
  });
  // Like the open counts, a risk that no row can hold is listed without one.
  const newRisksWithoutProduct = countNewRisks(
    newRisks,
    (risk) => risk.projectId === null || !projectMap.has(risk.projectId),
  );

  return { periods, rows, openRisks, newRisksWithoutProduct };
}

export function periodLeads(report: AnalyticsReport): LeadVelocityOutput[number] {
  const byLead = new Map(
    report.sections.map((section) => [
      section.authorId,
      {
        leadId: section.authorId,
        leadName: section.author.name,
        submittedSections: section.status === "submitted" ? 1 : 0,
      },
    ]),
  );
  return { ...analyticsPeriod(report), leads: [...byLead.values()] };
}

export function comparisonRows(
  cellsA: ReadonlyMap<string, ComparisonCell>,
  cellsB: ReadonlyMap<string, ComparisonCell>,
): PeriodComparisonOutput["rows"] {
  const allProjectIds = new Set<string>([...cellsA.keys(), ...cellsB.keys()]);

  return Array.from(allProjectIds).map((projectId) => {
    const ca = cellsA.get(projectId) ?? UNKNOWN_CELL;
    const cb = cellsB.get(projectId) ?? UNKNOWN_CELL;
    return {
      projectId,
      projectName: ca.catalogName ?? cb.catalogName ?? (ca.name || cb.name),
      statusA: ca.status,
      statusB: cb.status,
      riskCountA: ca.risks,
      riskCountB: cb.risks,
      riskDelta: cb.risks - ca.risks,
    };
  });
}
