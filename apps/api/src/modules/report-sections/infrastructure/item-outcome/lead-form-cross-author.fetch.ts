import type { $Enums } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { compareReportRecords, omitProperties } from "@weeklyreport/shared";

type PrismaReader = Prisma.TransactionClient;

// The caller's distinct assigned productIds (report-wide; assignments are not
// report-scoped). Both cross-author reads start from this same join.
export async function fetchViewerProjectIds(
  prisma: PrismaReader,
  userId: string,
): Promise<string[]> {
  const assignments = await prisma.stageAssignment.findMany({
    where: { userId },
    select: { projectId: true },
  });
  return [...new Set(assignments.map((r) => r.projectId))];
}

// Other users' stage assignments on the caller's products (status-only read).
export function fetchForeignStatusAssignments(
  prisma: PrismaReader,
  myProjectIds: string[],
  userId: string,
): Prisma.PrismaPromise<
  {
    user: { id: string; name: string };
    project: { id: string; archived: boolean; name: string };
    stage: { name: string };
    stageId: string;
    projectId: string;
  }[]
> {
  return prisma.stageAssignment.findMany({
    where: { projectId: { in: myProjectIds }, userId: { not: userId } },
    select: {
      projectId: true,
      stageId: true,
      project: { select: { id: true, name: true, archived: true } },
      stage: { select: { name: true } },
      user: { select: { id: true, name: true } },
    },
  });
}

const foreignStatusSectionSelect = {
  authorId: true,
  // Complete risks only: an incomplete risk is its author's private
  // draft and colours no stage for a co-owner.
  risks: {
    where: { impact: { not: null }, mitigation: { not: null } },
    select: { projectId: true, severity: true, stageNames: true },
  },
  stageStatuses: {
    select: { projectId: true, stageId: true, status: true },
  },
} as const;

// Persisted stage traffic + covering risks per foreign author. Stage status is
// RISK-DERIVED (covering risks that name the stage), never the foreign item
// text; persisted traffic is the empty/non-empty base when no risk covers it.
export function fetchForeignStatusSections(
  prisma: PrismaReader,
  reportId: string,
  otherUserIds: string[],
): Prisma.PrismaPromise<
  {
    stageStatuses: {
      status: $Enums.TrafficLightStatus | null;
      stageId: string;
      projectId: string;
    }[];
    risks: { projectId: string | null; stageNames: string[]; severity: string }[];
    authorId: string;
  }[]
> {
  return prisma.reportSection.findMany({
    where: { reportId, authorId: { in: otherUserIds } },
    select: foreignStatusSectionSelect,
  });
}

// Co-owners on shared, NON-ARCHIVED products, with the author's role (the
// full-content read scopes to non-archived products only).
export function fetchForeignContentAssignments(
  prisma: PrismaReader,
  myProjectIds: string[],
  userId: string,
): Prisma.PrismaPromise<
  {
    user: { id: string; name: string; role: $Enums.Role };
    stage: { name: string };
    stageId: string;
    projectId: string;
  }[]
> {
  return prisma.stageAssignment.findMany({
    where: {
      projectId: { in: myProjectIds },
      userId: { not: userId },
      project: { archived: false },
    },
    select: {
      projectId: true,
      stageId: true,
      stage: { select: { name: true } },
      user: { select: { id: true, name: true, role: true } },
    },
  });
}

// Foreign sections with full item/risk/decision text + covering risks.
// Keep the complete full-content select shape explicit and reusable.
const foreignContentSectionSelect = {
  authorId: true,
  items: {
    orderBy: { stableId: "asc" },
    select: {
      stableId: true,
      id: true,
      projectId: true,
      type: true,
      text: true,
      tag: true,
      workflowStatus: true,
      carriedOver: true,
      priorityRank: true,
      stageNames: true,
    },
  },
  risks: {
    orderBy: { stableId: "asc" },
    select: {
      stableId: true,
      id: true,
      projectId: true,
      risk: true,
      impact: true,
      mitigation: true,
      severity: true,
      stageNames: true,
    },
  },
  decisions: {
    orderBy: { stableId: "asc" },
    select: {
      stableId: true,
      id: true,
      projectId: true,
      text: true,
      owner: true,
      deadline: true,
      impact: true,
      resolvedAt: true,
      stageNames: true,
    },
  },
  stageStatuses: {
    select: { projectId: true, stageId: true, status: true },
  },
} as const;

interface ForeignContentItemRow {
  type: $Enums.ItemType;
  id: string;
  tag: string;
  projectId: string | null;
  text: string;
  workflowStatus: $Enums.ItemWorkflowStatus;
  carriedOver: boolean;
  priorityRank: number | null;
  stageNames: string[];
}

interface ForeignContentRiskRow {
  risk: string;
  id: string;
  projectId: string | null;
  stageNames: string[];
  impact: string | null;
  mitigation: string | null;
  severity: string;
}

interface ForeignContentDecisionRow {
  id: string;
  deadline: Date | null;
  productId: string | null;
  text: string;
  stageNames: string[];
  impact: string | null;
  owner: string;
  resolvedAt: Date | null;
}

// Keep the ordering key private to the query. Co-author views only expose the physical ID.
function inRecordOrder<T extends { stableId: string }>(rows: readonly T[]) {
  return rows.toSorted(compareReportRecords).map((row) => omitProperties(row, ["stableId"]));
}

interface ForeignContentSection {
  stageStatuses: {
    status: $Enums.TrafficLightStatus | null;
    stageId: string;
    projectId: string;
  }[];
  items: ForeignContentItemRow[];
  risks: ForeignContentRiskRow[];
  decisions: ForeignContentDecisionRow[];
  authorId: string;
}

export async function fetchForeignContentSections(
  prisma: PrismaReader,
  reportId: string,
  otherUserIds: string[],
): Promise<ForeignContentSection[]> {
  const sections = await prisma.reportSection.findMany({
    where: { reportId, authorId: { in: otherUserIds } },
    select: foreignContentSectionSelect,
  });
  return sections.map((section) => ({
    ...section,
    items: inRecordOrder(section.items),
    risks: inRecordOrder(section.risks),
    decisions: inRecordOrder(section.decisions).map(({ projectId, ...decision }) => ({
      ...decision,
      productId: projectId,
    })),
  }));
}
