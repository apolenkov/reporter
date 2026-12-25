import type { Prisma } from "@prisma/client";
import type { TrafficLightStatus } from "@weeklyreport/shared";
import type { UserSession } from "@weeklyreport/shared";

// Cross-group leak gate: the fixture is deliberately ONE unified published
// Report holding BOTH a group-A and a group-B section, because two
// single-group reports would false-green the nested-include scope.
export const GROUP_B = "b0000000-0000-4000-8000-00000000000b";

export const LEAD_B = "b0000000-0000-4000-8000-0000000000b1";

export const PROJECT_B = "b0000000-0000-4000-8000-0000000000b2";

export const SECTION_B = "b0000000-0000-4000-8000-0000000000b3";

export const HISTORY_INPUT = {
  periodFrom: "2026-04-01",
  periodTo: "2026-04-30",
};

// Real-Postgres day-range gate on a stored full-timestamp `periodEnd`; admin
// session so group scoping cannot confound it. Must stay FIRST in the file: the
// group-scoping block runs last and owns the one `disconnectTestPrisma()`.
export const DR_GROUP = "c0000000-0000-4000-8000-00000000000c";

export const DR_LEAD = "c0000000-0000-4000-8000-0000000000c1";

export const DR_PROJECT = "c0000000-0000-4000-8000-0000000000c2";

export const adminDR: UserSession = {
  userId: "c0000000-0000-4000-8000-0000000000c3",
  email: "admin-dr@test.local",
  name: "Admin DR",
  role: "admin",
  activeReportId: null,
  activeReportSectionId: null,
  reportingGroupId: DR_GROUP,
};

export const MAY = { periodFrom: "2026-05-01", periodTo: "2026-05-31" };

export interface AnalyticsSnapshotSection {
  readonly sectionId: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly projectId?: string;
  readonly projectName?: string;
  readonly status?: TrafficLightStatus;
  readonly sectionStatus: "submitted" | "draft";
  readonly risks?: number;
}

function snapshotProjects(section: AnalyticsSnapshotSection) {
  if (section.projectId === undefined) return [];
  return [
    {
      projectId: section.projectId,
      projectName: section.projectName ?? "Project",
      trafficLight: section.status ?? null,
      ownedStages: [],
      stageSet: [],
      ownerGroupId: section.groupId,
    },
  ];
}

/** Fabricated ids reuse the section id and replace its last four characters with the record kind. */
const ID_KIND_REPLACED_CHARS = 4;
/** Ordinals are three digits wide, as the generated ids are. */
const ORDINAL_DIGITS = 3;

function snapshotRisks(section: AnalyticsSnapshotSection) {
  // Iteration callback: the element arrives first; the argument actually read sits after it.
  return Array.from({ length: section.risks ?? 0 }, (_unused, index) => ({
    id: `${section.sectionId.slice(0, -ID_KIND_REPLACED_CHARS)}1${String(index).padStart(ORDINAL_DIGITS, "0")}`,
    stableId: `${section.sectionId.slice(0, -ID_KIND_REPLACED_CHARS)}2${String(index).padStart(ORDINAL_DIGITS, "0")}`,
    projectId: section.projectId,
    activityId: null,
    risk: `risk ${String(index)}`,
    impact: "impact",
    mitigation: "mitigation",
    severity: "at-risk",
    stageNames: ["Development"],
  }));
}

function snapshotSection(
  section: AnalyticsSnapshotSection,
  report: { readonly reportId: string; readonly publishedAt: Date },
) {
  return {
    reportSectionId: section.sectionId,
    reportId: report.reportId,
    authorId: section.authorId,
    authorName: section.authorName,
    authorRole: "lead",
    version: 1,
    status: section.sectionStatus,
    submittedAt: section.sectionStatus === "submitted" ? report.publishedAt.toISOString() : null,
    late: false,
    projects: snapshotProjects(section),
    referencedProjects: [],
    items: [],
    risks: snapshotRisks(section),
    decisions: [],
    activities: [],
    reviews: [],
    groupId: section.groupId,
    groupName: section.groupName,
  };
}

export function analyticsSnapshot(args: {
  readonly reportId: string;
  readonly periodStart: Date | string;
  readonly periodEnd: Date | string;
  readonly publishedAt: Date;
  readonly sections: readonly AnalyticsSnapshotSection[];
}): Prisma.InputJsonValue {
  const iso = (value: Date | string) => new Date(value).toISOString();
  return {
    reportId: args.reportId,
    periodStart: iso(args.periodStart),
    periodEnd: iso(args.periodEnd),
    deadline: iso(args.periodEnd),
    status: "published",
    publishedAt: args.publishedAt.toISOString(),
    publishedById: null,
    publishedByName: null,
    portfolioOverview: {
      status: "green",
      totals: { green: 0, yellow: 0, red: 0 },
    },
    sections: args.sections.map((section) => snapshotSection(section, args)),
  };
}
