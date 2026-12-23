import {
  type MyHistoryEntry,
  myHistoryEntrySchema,
  productStatusIn,
  type PublishedReportSectionReadModel,
  type PublishedReportSnapshot,
  type RecordOmissionSummary,
  type ReportSectionReadModel,
  type ReportSectionStatus,
  type ReportStatus,
  type RetainedDraftCounts,
  summarizeRecordOmissions,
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

export function productSignals(
  section: ReportSectionReadModel,
): Pick<MyHistorySectionRow, "productLights" | "markedWithoutRiskCount"> {
  const products = section.projects.map((project) => ({
    projectId: project.projectId,
    ...productStatusIn(section, project),
  }));
  return {
    productLights: products.map(({ projectId, status }) => ({ projectId, status })),
    markedWithoutRiskCount: products.filter(({ unbackedMark }) => unbackedMark !== null).length,
  };
}

export function toPublishedReportFacts(
  snapshot: PublishedReportSnapshot,
  archived: boolean,
  publishedAt: Date,
): MyHistorySectionRow["report"] {
  return {
    id: snapshot.reportId,
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    deadline: snapshot.deadline,
    status: snapshot.status,
    archived,
    // Callers pass only periods whose periodStatus is `published`; a reopened one is read live.
    reopened: false,
    publishedAt,
  };
}

type PublishedRecords = Pick<
  MyHistorySectionRow,
  "items" | "risks" | "decisions" | "projectStatuses" | "stageStatuses"
>;

// A published record keeps no time of its own: each takes the publication time.
function toPublishedRecords(
  section: PublishedReportSectionReadModel,
  updatedAt: Date,
): PublishedRecords {
  return {
    items: section.items.map((item) => ({
      projectId: item.projectId ?? null,
      updatedAt,
      priorityRank: item.priorityRank ?? null,
    })),
    risks: section.risks.map((risk) => ({ projectId: risk.projectId ?? null, updatedAt })),
    decisions: section.decisions.map((decision) => ({
      productId: decision.productId ?? null,
      updatedAt,
    })),
    projectStatuses: section.projects.map((project) => ({
      projectId: project.projectId,
      status: project.trafficLight,
      updatedAt,
    })),
    stageStatuses: section.projects.flatMap((project) =>
      project.ownedStages.map(() => ({ projectId: project.projectId, updatedAt })),
    ),
  };
}

export function toPublishedHistoryRow(
  section: PublishedReportSectionReadModel,
  report: MyHistorySectionRow["report"],
  publishedAt: Date,
): MyHistorySectionRow {
  return {
    id: section.reportSectionId,
    status: section.status,
    submittedAt: section.submittedAt,
    createdAt: null,
    updatedAt: null,
    report,
    ...toPublishedRecords(section, publishedAt),
    ...productSignals(section),
    // The author's own section, so the frozen count needs no scope lens.
    publishedOmissions: summarizeRecordOmissions([section.recordOmission]),
  };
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
