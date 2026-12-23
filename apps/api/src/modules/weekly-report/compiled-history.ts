import {
  type AssembledReport,
  buildPortfolioProductsFromSnapshotSections,
  type CompiledHistoryEntry,
  productStatusIn,
} from "@weeklyreport/shared";

// Frozen, already-scoped report shape keeps compiled-history projection
// independent of Prisma query types.
export interface CompiledHistoryReportRow {
  readonly archived: boolean;
  readonly reopened: boolean;
  readonly snapshot: AssembledReport;
}

export interface CompiledHistoryData {
  readonly reports: readonly CompiledHistoryReportRow[];
  readonly archiveCount: number;
  readonly completedStreak: number;
  readonly truncated: boolean;
  readonly organizationTimeZone: string;
}

function countMarkedProducts(sections: AssembledReport["sections"]): number {
  return new Set(
    sections.flatMap((section) =>
      section.projects
        .filter((project) => productStatusIn(section, project).unbackedMark !== null)
        .map(({ projectId }) => projectId),
    ),
  ).size;
}

// Activity-parented rows carry a null product FK and contribute no product id.
function collectProductIds(sections: AssembledReport["sections"]): ReadonlySet<string> {
  return new Set([
    ...sections.flatMap((section) => section.projects.map(({ projectId }) => projectId)),
    ...sections
      .flatMap((section) => section.items)
      .flatMap((row) => (row.projectId ? [row.projectId] : [])),
    ...sections
      .flatMap((section) => section.risks)
      .flatMap((row) => (row.projectId ? [row.projectId] : [])),
    ...sections
      .flatMap((section) => section.decisions)
      .flatMap((row) => (row.productId ? [row.productId] : [])),
  ]);
}

// The frozen totals skip products without a status, including those only a
// record names.
function trafficLightsWithEmpty(
  snapshot: AssembledReport,
  productCount: number,
): CompiledHistoryEntry["trafficLights"] {
  const lit = buildPortfolioProductsFromSnapshotSections(snapshot.sections).filter(
    ({ worstStatus }) => worstStatus !== null,
  );
  return { ...snapshot.portfolioOverview.totals, empty: productCount - lit.length };
}

function foldReportEntry(report: CompiledHistoryReportRow): CompiledHistoryEntry {
  const { snapshot } = report;
  const items = snapshot.sections.flatMap((section) => section.items);
  const risks = snapshot.sections.flatMap((section) => section.risks);
  const decisions = snapshot.sections.flatMap((section) => section.decisions);
  const productIds = collectProductIds(snapshot.sections);

  return {
    reportId: snapshot.reportId,
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    publishedAt: snapshot.publishedAt,
    archived: report.archived,
    reopened: report.reopened,
    // The auto-publisher signs a snapshot without a person behind it.
    publishedByName: snapshot.publishedById === null ? null : snapshot.publishedByName,
    trafficLights: trafficLightsWithEmpty(snapshot, productIds.size),
    markedWithoutRiskCount: countMarkedProducts(snapshot.sections),
    itemCount: items.length,
    riskCount: risks.length,
    decisionCount: decisions.length,
    priorityCount: items.filter((i) => i.priorityRank != null).length,
    sectionCount: snapshot.sections.length,
    productCount: productIds.size,
  };
}

export function buildCompiledHistoryEntries(
  reports: readonly CompiledHistoryReportRow[],
): CompiledHistoryEntry[] {
  return reports.filter((report) => report.snapshot.sections.length > 0).map(foldReportEntry);
}
