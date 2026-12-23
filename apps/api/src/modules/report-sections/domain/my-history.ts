import {
  type MyHistoryEntry,
  myHistoryEntrySchema,
  type RecordOmissionSummary,
  type ReportSectionStatus,
  type ReportStatus,
  type RetainedDraftCounts,
  type TrafficLightStatus,
} from "@weeklyreport/shared";

// Prisma-free row shape for myHistory (service must not import @prisma/client).
export interface MyHistorySectionRow {
  readonly id: string;
  readonly status: ReportSectionStatus;
  readonly submittedAt: Date | null;
  // Null for a published week: its snapshot keeps neither time.
  readonly createdAt: Date | null;
  readonly updatedAt: Date | null;
  readonly report: {
    readonly id: string;
    readonly periodStart: Date;
    readonly periodEnd: Date;
    readonly deadline: Date | null;
    readonly status: ReportStatus;
    readonly archived: boolean;
    readonly reopened: boolean;
    readonly publishedAt: Date | null;
  };
  readonly items: readonly {
    readonly projectId: string | null;
    readonly updatedAt: Date;
    readonly priorityRank: number | null;
  }[];
  readonly risks: readonly {
    readonly projectId: string | null;
    readonly updatedAt: Date;
  }[];
  readonly decisions: readonly {
    readonly productId: string | null;
    readonly updatedAt: Date;
  }[];
  readonly projectStatuses: readonly {
    readonly projectId: string;
    readonly status: TrafficLightStatus | null;
    readonly updatedAt: Date;
  }[];
  // Effective light per product as the report shows it (covering-risk floor
  // applied); the card totals must agree with the report, not the raw rows.
  readonly productLights: readonly {
    readonly projectId: string;
    readonly status: TrafficLightStatus | null;
  }[];
  readonly markedWithoutRiskCount: number;
  readonly stageStatuses: readonly {
    readonly projectId: string;
    readonly updatedAt: Date;
  }[];
  // Frozen with a publication; absent on live rows.
  readonly publishedOmissions?: RecordOmissionSummary;
  // What the entitled author's source holds now; absent when nothing to recover.
  readonly retainedDrafts?: RetainedDraftCounts;
}

// A product named only by a record carries no light, so `empty` is what the
// other three leave of the product count and the four always add up to it.
function countTrafficLights(s: MyHistorySectionRow): NonNullable<MyHistoryEntry["trafficLights"]> {
  const count = (light: TrafficLightStatus) =>
    s.productLights.filter(({ status }) => status === light).length;
  const lit = { green: count("green"), yellow: count("yellow"), red: count("red") };
  return { ...lit, empty: countDistinctProducts(s) - lit.green - lit.yellow - lit.red };
}

// Activity-parented rows carry null product FK — no product-id count.
function countDistinctProducts(s: MyHistorySectionRow): number {
  return new Set([
    ...s.productLights.map((row) => row.projectId),
    ...s.projectStatuses.map((row) => row.projectId),
    ...s.stageStatuses.map((row) => row.projectId),
    ...s.items.flatMap((row) => (row.projectId ? [row.projectId] : [])),
    ...s.risks.flatMap((row) => (row.projectId ? [row.projectId] : [])),
    ...s.decisions.flatMap((row) => (row.productId ? [row.productId] : [])),
  ]).size;
}

// Newest touch across the section and the persisted child subsets loaded here;
// unknown when the section itself has no edit time.
function resolveLastEditAt(s: MyHistorySectionRow): Date | null {
  if (s.updatedAt === null) return null;
  return [
    ...s.items.map((row) => row.updatedAt),
    ...s.risks.map((row) => row.updatedAt),
    ...s.decisions.map((row) => row.updatedAt),
    ...s.projectStatuses.map((row) => row.updatedAt),
    ...s.stageStatuses.map((row) => row.updatedAt),
  ].reduce((latest, date) => (date > latest ? date : latest), s.updatedAt);
}

function toHistoryEntry(s: MyHistorySectionRow) {
  return {
    sectionId: s.id,
    reportId: s.report.id,
    periodStart: s.report.periodStart,
    periodEnd: s.report.periodEnd,
    deadline: s.report.deadline,
    reportStatus: s.report.status,
    sectionStatus: s.status,
    archived: s.report.archived,
    reopened: s.report.reopened,
    submittedAt: s.submittedAt,
    publishedAt: s.report.publishedAt,
    createdAt: s.createdAt ?? undefined,
    updatedAt: s.updatedAt ?? undefined,
    lastEditAt: resolveLastEditAt(s),
    itemCount: s.items.length,
    riskCount: s.risks.length,
    decisionCount: s.decisions.length,
    priorityCount: s.items.filter((i) => i.priorityRank != null).length,
    productCount: countDistinctProducts(s),
    trafficLights: countTrafficLights(s),
    markedWithoutRiskCount: s.markedWithoutRiskCount,
    publishedOmissions: s.publishedOmissions,
    retainedDrafts: s.retainedDrafts,
  };
}

export function buildMyHistoryEntries(sections: readonly MyHistorySectionRow[]): MyHistoryEntry[] {
  return myHistoryEntrySchema.array().parse(sections.map(toHistoryEntry));
}
