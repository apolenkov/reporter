import type { UserSession } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { AnalyticsPrismaRepository } from "../analytics.prisma-repository.js";

const REPORT_ID = "10000000-0000-4000-8000-000000000001";
const SECTION_A = "20000000-0000-4000-8000-000000000001";
const SECTION_B = "20000000-0000-4000-8000-000000000002";
const LEAD_A = "30000000-0000-4000-8000-000000000001";
const LEAD_B = "30000000-0000-4000-8000-000000000002";
const GROUP_A = "40000000-0000-4000-8000-000000000001";
const GROUP_B = "40000000-0000-4000-8000-000000000002";
const PROJECT_A = "60000000-0000-4000-8000-000000000001";
const PROJECT_B = "60000000-0000-4000-8000-000000000002";
const INPUT = { periodFrom: "2026-04-01", periodTo: "2026-04-30" };

const headA: UserSession = {
  userId: "50000000-0000-4000-8000-000000000001",
  email: "head-a@test.local",
  name: "Head A",
  role: "head",
  activeReportId: null,
  activeReportSectionId: null,
  reportingGroupId: GROUP_A,
};
const adminSession: UserSession = { ...headA, role: "admin" };

interface SectionInput {
  readonly sectionId: string;
  readonly authorId: string;
  readonly groupId: string;
  readonly projectId: string;
  readonly projectName: string;
  readonly risks: number;
}

function snapshotSection(input: SectionInput) {
  return {
    reportSectionId: input.sectionId,
    reportId: REPORT_ID,
    authorId: input.authorId,
    authorName: `Lead ${input.projectName}`,
    authorRole: "lead",
    version: 1,
    status: "submitted",
    submittedAt: "2026-04-20T12:00:00.000Z",
    late: false,
    projects: [
      {
        projectId: input.projectId,
        projectName: input.projectName,
        trafficLight: "green",
        ownedStages: [],
        stageSet: [],
        ownerGroupId: input.groupId,
      },
    ],
    referencedProjects: [],
    items: [],
    // Iteration callback: the element arrives first; the argument actually read sits after it.
    risks: Array.from({ length: input.risks }, (_unused, index) => ({
      id: `70000000-0000-4000-8000-00000000${String(index).padStart(4, "0")}`,
      stableId: `80000000-0000-4000-8000-00000000${String(index).padStart(4, "0")}`,
      projectId: input.projectId,
      activityId: null,
      risk: `risk ${String(index)}`,
      impact: "impact",
      mitigation: "mitigation",
      severity: "at-risk",
      stageNames: ["Development"],
    })),
    decisions: [],
    activities: [],
    reviews: [],
    groupId: input.groupId,
    groupName: `Group ${input.groupId.at(-1) ?? "?"}`,
  };
}

const sectionA: SectionInput = {
  sectionId: SECTION_A,
  authorId: LEAD_A,
  groupId: GROUP_A,
  projectId: PROJECT_A,
  projectName: "Project A",
  risks: 0,
};
const sectionB: SectionInput = {
  sectionId: SECTION_B,
  authorId: LEAD_B,
  groupId: GROUP_B,
  projectId: PROJECT_B,
  projectName: "Project B",
  risks: 1,
};

function repositoryWithBothGroups() {
  const publishedSnapshot = {
    reportId: REPORT_ID,
    periodStart: "2026-04-15T00:00:00.000Z",
    periodEnd: "2026-04-21T12:00:00.000Z",
    deadline: "2026-04-20T00:00:00.000Z",
    status: "published",
    publishedAt: "2026-04-21T13:00:00.000Z",
    publishedById: null,
    publishedByName: null,
    portfolioOverview: { status: "green", totals: { green: 0, yellow: 0, red: 0 } },
    sections: [snapshotSection(sectionA), snapshotSection(sectionB)],
  };
  const findMany = vi.fn().mockResolvedValue([
    {
      id: REPORT_ID,
      periodEnd: new Date("2026-04-21T12:00:00.000Z"),
      createdAt: new Date("2026-04-22T12:00:00.000Z"),
      publishedSnapshot,
    },
  ]);
  const prisma = { report: { findMany } } as unknown as PrismaService;
  return new AnalyticsPrismaRepository(prisma);
}

// An empty previous week, then one risk in each group's section.
function repositoryWithTwoWeeks() {
  const week = (reportId: string, periodEnd: string, risks: number) => ({
    id: reportId,
    periodEnd: new Date(periodEnd),
    createdAt: new Date(periodEnd),
    publishedSnapshot: {
      reportId,
      periodStart: periodEnd,
      periodEnd,
      deadline: periodEnd,
      status: "published",
      publishedAt: periodEnd,
      publishedById: null,
      publishedByName: null,
      portfolioOverview: { status: "green", totals: { green: 0, yellow: 0, red: 0 } },
      // Record ids are unique within one snapshot, so each section numbers its own.
      sections: [sectionA, sectionB].map((section, position) => {
        const built = snapshotSection({ ...section, risks });
        return {
          ...built,
          reportId,
          risks: built.risks.map((risk) => ({
            ...risk,
            id: risk.id.replace("70000000", `7000000${String(position)}`),
            stableId: risk.stableId.replace("80000000", `8000000${String(position)}`),
          })),
        };
      }),
    },
  });
  const findMany = vi
    .fn()
    .mockResolvedValue([
      week("10000000-0000-4000-8000-000000000002", "2026-04-14T12:00:00.000Z", 0),
      week(REPORT_ID, "2026-04-21T12:00:00.000Z", 1),
    ]);
  return new AnalyticsPrismaRepository({ report: { findMany } } as unknown as PrismaService);
}

describe("AnalyticsPrismaRepository new risk scope", () => {
  it("counts new risks only from sections the reader's group may see", async () => {
    const repo = repositoryWithTwoWeeks();

    const scoped = await repo.trafficLightHistory(INPUT, headA);
    const whole = await repo.trafficLightHistory(INPUT, adminSession);

    expect(scoped.rows.map((row) => [row.projectId, row.newRiskCounts])).toEqual([
      [PROJECT_A, [null, 1]],
    ]);
    expect(scoped.newRisksWithoutProduct).toEqual([null, 0]);
    expect(whole.rows.map((row) => [row.projectId, row.newRiskCounts])).toEqual([
      [PROJECT_A, [null, 1]],
      [PROJECT_B, [null, 1]],
    ]);
    expect(JSON.stringify(whole)).not.toContain("risk 0");
  });

  it("applies the lead and product filters to new risk counts as well", async () => {
    const repo = repositoryWithTwoWeeks();

    const byLead = await repo.trafficLightHistory({ ...INPUT, leadId: LEAD_B }, adminSession);
    const byProduct = await repo.trafficLightHistory(
      { ...INPUT, projectId: PROJECT_A },
      adminSession,
    );

    expect(byLead.rows.map((row) => [row.projectId, row.newRiskCounts])).toEqual([
      [PROJECT_B, [null, 1]],
    ]);
    expect(byProduct.rows.map((row) => [row.projectId, row.newRiskCounts])).toEqual([
      [PROJECT_A, [null, 1]],
    ]);
    expect(byProduct.newRisksWithoutProduct).toEqual([null, 0]);
  });
});

describe("AnalyticsPrismaRepository open risk scope", () => {
  it("counts risks only from sections the reader's group may see", async () => {
    const repo = repositoryWithBothGroups();

    const scoped = await repo.trafficLightHistory(INPUT, headA);
    const whole = await repo.trafficLightHistory(INPUT, adminSession);

    expect(scoped.openRisks).toEqual([0]);
    expect(scoped.rows).toEqual([
      {
        projectId: PROJECT_A,
        projectName: "Project A",
        statuses: ["green"],
        riskCounts: [0],
        newRiskCounts: [null],
      },
    ]);
    expect(whole.openRisks).toEqual([1]);
    expect(whole.rows).toEqual([
      {
        projectId: PROJECT_A,
        projectName: "Project A",
        statuses: ["green"],
        riskCounts: [0],
        newRiskCounts: [null],
      },
      {
        projectId: PROJECT_B,
        projectName: "Project B",
        statuses: ["green"],
        riskCounts: [1],
        newRiskCounts: [null],
      },
    ]);
  });

  it("applies the lead and product filters to risk counts as well", async () => {
    const repo = repositoryWithBothGroups();

    const byLead = await repo.trafficLightHistory({ ...INPUT, leadId: LEAD_B }, adminSession);
    const byProduct = await repo.trafficLightHistory(
      { ...INPUT, projectId: PROJECT_A },
      adminSession,
    );

    expect(byLead.openRisks).toEqual([1]);
    expect(byLead.rows).toEqual([
      {
        projectId: PROJECT_B,
        projectName: "Project B",
        statuses: ["green"],
        riskCounts: [1],
        newRiskCounts: [null],
      },
    ]);
    expect(byProduct.openRisks).toEqual([0]);
    expect(byProduct.rows).toEqual([
      {
        projectId: PROJECT_A,
        projectName: "Project A",
        statuses: ["green"],
        riskCounts: [0],
        newRiskCounts: [null],
      },
    ]);
  });
});
