import type { UserSession } from "@weeklyreport/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { createNullLogger } from "../../../lib/logger/logger.js";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedAppSettings,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { ensureLeadSection } from "../../report-sections/application/ensure-lead-section.js";
import { NOOP_REPORT_SECTIONS_TELEMETRY } from "../../report-sections/application/lead-form/report-sections-telemetry.port.js";
import {
  ReportSectionAccessError,
  ReportSectionsService,
} from "../../report-sections/application/report-sections/report-sections.service";
import { ReportSectionsPrismaRepository } from "../../report-sections/infrastructure/report-sections/report-sections.prisma-repository";
import { WeeklyReportPrismaRepository } from "../weekly-report/weekly-report.prisma-repository";
import { WeeklyReportService } from "../weekly-report/weekly-report.service";

const GROUP_ID = "c0000000-0000-4000-a000-000000001624";
const HEAD_ID = "c0000000-0000-4000-a000-000000001600";
const LEAD_A_ID = "c0000000-0000-4000-a000-000000001601";
const LEAD_B_ID = "c0000000-0000-4000-a000-000000001602";
const REPORT_ID = "c0000000-0000-4000-a000-000000001610";

const STAGE_DEV_ID = "c0000000-0000-4000-a000-000000001621";
const STAGE_DESIGN_ID = "c0000000-0000-4000-a000-000000001622";
const STAGE_QA_ID = "c0000000-0000-4000-a000-000000001623";

const PRODUCT_1_ID = "c0000000-0000-4000-a000-000000001631";
const PRODUCT_2_ID = "c0000000-0000-4000-a000-000000001632";
const PRODUCT_3_ID = "c0000000-0000-4000-a000-000000001633";
const UNSTAGED_4_ID = "c0000000-0000-4000-a000-000000001634";
const UNSTAGED_5_ID = "c0000000-0000-4000-a000-000000001635";

const headSession: UserSession = {
  userId: HEAD_ID,
  email: "head-1624@test.local",
  name: "Team Head",
  role: "head",
  reportingGroupId: GROUP_ID,
};

function makeUser(id: string, role: "head" | "lead", tag: string) {
  return {
    id,
    email: `${role}-${tag}-1624@test.local`,
    name: `${role} ${tag}`,
    lastName: tag,
    firstName: role,
    role,
    samlId: `${role}-${tag}-1624`,
    reportingGroupId: GROUP_ID,
  };
}

function makeItem(projectId: string, text: string, stageNames: string[]) {
  return {
    projectId,
    type: "current" as const,
    text,
    tag: "feature",
    workflowStatus: "in_progress" as const,
    carriedOver: false,
    stageNames,
  };
}

function draftForLeadA(reportSectionId: string, version: number) {
  return {
    reportSectionId,
    version,
    status: "draft" as const,
    projectStatuses: [
      { projectId: PRODUCT_1_ID, status: "green" as const },
      { projectId: PRODUCT_2_ID, status: "green" as const },
      { projectId: UNSTAGED_4_ID, status: "green" as const, note: "Alpha unstaged note" },
    ],
    stageStatuses: [
      { projectId: PRODUCT_1_ID, stageId: STAGE_DEV_ID, status: "green" as const },
      { projectId: PRODUCT_2_ID, stageId: STAGE_DESIGN_ID, status: "green" as const },
    ],
    activityStatuses: [],
    items: [
      makeItem(PRODUCT_1_ID, "Alpha staged 1 update", ["Development"]),
      makeItem(PRODUCT_2_ID, "Alpha staged 2 update", ["Design"]),
      makeItem(UNSTAGED_4_ID, "Alpha unstaged 4 update", []),
    ],
    risks: [],
    decisions: [],
  };
}

function draftForLeadB(reportSectionId: string, version: number) {
  return {
    reportSectionId,
    version,
    status: "draft" as const,
    projectStatuses: [
      { projectId: PRODUCT_3_ID, status: "green" as const },
      { projectId: UNSTAGED_5_ID, status: "green" as const, note: "Beta unstaged note" },
    ],
    stageStatuses: [{ projectId: PRODUCT_3_ID, stageId: STAGE_QA_ID, status: "green" as const }],
    activityStatuses: [],
    items: [
      makeItem(PRODUCT_3_ID, "Beta staged 3 update", ["QA"]),
      makeItem(UNSTAGED_5_ID, "Beta unstaged 5 update", []),
    ],
    risks: [],
    decisions: [],
  };
}

async function seedTeamAndFiveObjects(prisma: ReturnType<typeof createTestPrisma>) {
  await prisma.reportingGroup.create({ data: { id: GROUP_ID, name: "Synthetic Team" } });
  await prisma.user.createMany({
    data: [
      makeUser(HEAD_ID, "head", "team"),
      makeUser(LEAD_A_ID, "lead", "alpha"),
      makeUser(LEAD_B_ID, "lead", "beta"),
    ],
  });
  await prisma.stage.createMany({
    data: [
      { id: STAGE_DEV_ID, name: "Development", sortOrder: 1 },
      { id: STAGE_DESIGN_ID, name: "Design", sortOrder: 2 },
      { id: STAGE_QA_ID, name: "QA", sortOrder: 3 },
    ],
  });
  await prisma.project.createMany({
    data: [
      { id: PRODUCT_1_ID, name: "Staged Alpha 1", groupId: GROUP_ID },
      { id: PRODUCT_2_ID, name: "Staged Alpha 2", groupId: GROUP_ID },
      { id: PRODUCT_3_ID, name: "Staged Beta 3", groupId: GROUP_ID },
      { id: UNSTAGED_4_ID, name: "Unstaged Alpha 4", groupId: GROUP_ID },
      { id: UNSTAGED_5_ID, name: "Unstaged Beta 5", groupId: GROUP_ID },
    ],
  });
}

async function seedAssignmentsAndReport(prisma: ReturnType<typeof createTestPrisma>) {
  await prisma.projectLead.createMany({
    data: [
      { projectId: PRODUCT_1_ID, leadId: LEAD_A_ID },
      { projectId: PRODUCT_2_ID, leadId: LEAD_A_ID },
      { projectId: PRODUCT_3_ID, leadId: LEAD_B_ID },
      { projectId: UNSTAGED_4_ID, leadId: LEAD_A_ID },
      { projectId: UNSTAGED_5_ID, leadId: LEAD_B_ID },
    ],
  });
  await prisma.stageAssignment.createMany({
    data: [
      { userId: LEAD_A_ID, projectId: PRODUCT_1_ID, stageId: STAGE_DEV_ID },
      { userId: LEAD_A_ID, projectId: PRODUCT_2_ID, stageId: STAGE_DESIGN_ID },
      { userId: LEAD_B_ID, projectId: PRODUCT_3_ID, stageId: STAGE_QA_ID },
    ],
  });
  await prisma.report.create({
    data: {
      id: REPORT_ID,
      periodStart: new Date("2026-12-21T00:00:00.000Z"),
      periodEnd: new Date("2026-12-27T00:00:00.000Z"),
      deadline: new Date("2026-12-26T18:00:00.000Z"),
      status: "draft",
      periodStatus: "open",
    },
  });
}

async function saveAndSubmit(
  sectionsService: ReportSectionsService,
  leadId: string,
  payload: ReturnType<typeof draftForLeadA>,
) {
  const draft = await sectionsService.saveDraft(payload, leadId);
  const submitted = await sectionsService.submitSection(
    { ...payload, version: draft.version, confirmed: true },
    leadId,
  );
  expect(submitted.status).toBe("submitted");
}

function summarizeOverview(
  report: Extract<
    Awaited<ReturnType<WeeklyReportService["getWeeklyReport"]>>,
    { status: "active" }
  >,
) {
  return Object.fromEntries(
    report.portfolioOverview.map((entry) => [entry.productId, entry.stageCount] as const),
  );
}

function summarizeItems(
  section: Extract<
    Awaited<ReturnType<WeeklyReportService["getWeeklyReport"]>>,
    { status: "active" }
  >["leadSections"][number],
) {
  return section.items
    .map((item) => ({
      projectId: item.projectId,
      text: item.text,
      stageNames: item.stageNames,
    }))
    .toSorted((a, b) => (a.projectId ?? "").localeCompare(b.projectId ?? ""));
}

function assertHeadReport(
  report: Awaited<ReturnType<WeeklyReportService["getWeeklyReport"]>>,
): void {
  expect(report.status).toBe("active");
  if (report.status !== "active") throw new Error("expected active");
  expect(report.totalLeads).toBe(2);
  expect(report.submissionCount).toBe(2);
  expect(report.portfolioOverview).toHaveLength(5);
  expect(summarizeOverview(report)).toEqual({
    [PRODUCT_1_ID]: 1,
    [PRODUCT_2_ID]: 1,
    [PRODUCT_3_ID]: 1,
    [UNSTAGED_4_ID]: 0,
    [UNSTAGED_5_ID]: 0,
  });

  const sectionA = expectDefined(report.leadSections.find((s) => s.authorId === LEAD_A_ID));
  const sectionB = expectDefined(report.leadSections.find((s) => s.authorId === LEAD_B_ID));
  expect(summarizeItems(sectionA)).toEqual([
    { projectId: PRODUCT_1_ID, text: "Alpha staged 1 update", stageNames: ["Development"] },
    { projectId: PRODUCT_2_ID, text: "Alpha staged 2 update", stageNames: ["Design"] },
    { projectId: UNSTAGED_4_ID, text: "Alpha unstaged 4 update", stageNames: [] },
  ]);
  expect(summarizeItems(sectionB)).toEqual([
    { projectId: PRODUCT_3_ID, text: "Beta staged 3 update", stageNames: ["QA"] },
    { projectId: UNSTAGED_5_ID, text: "Beta unstaged 5 update", stageNames: [] },
  ]);
  expect(sectionA.projects.find((p) => p.projectId === UNSTAGED_4_ID)?.note).toBe(
    "Alpha unstaged note",
  );
  expect(sectionB.projects.find((p) => p.projectId === UNSTAGED_5_ID)?.note).toBe(
    "Beta unstaged note",
  );
}

describe("one team, two leads, five objects (3 staged + 2 unstaged)", () => {
  const prisma = createTestPrisma();
  let sectionsService: ReportSectionsService;
  let reportService: WeeklyReportService;

  beforeAll(() => {
    const logger = createNullLogger();
    sectionsService = new ReportSectionsService(
      new ReportSectionsPrismaRepository(prisma as unknown as PrismaService),
      NOOP_REPORT_SECTIONS_TELEMETRY,
      logger,
    );
    reportService = new WeeklyReportService(
      new WeeklyReportPrismaRepository(prisma as unknown as PrismaService),
      logger,
    );
  });

  beforeEach(async () => {
    await cleanDatabase();
    await seedAppSettings(prisma);
    await seedTeamAndFiveObjects(prisma);
    await seedAssignmentsAndReport(prisma);
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  it("provisions both leads, saves staged and unstaged entries, and compiles all five for the head", async () => {
    const entryA = await ensureLeadSection(prisma, REPORT_ID, LEAD_A_ID);
    const entryB = await ensureLeadSection(prisma, REPORT_ID, LEAD_B_ID);
    const viewA = await sectionsService.getActiveSection(entryA.sectionId, LEAD_A_ID);
    const viewB = await sectionsService.getActiveSection(entryB.sectionId, LEAD_B_ID);

    expect(viewA.projects.map((p) => p.projectId).toSorted()).toEqual(
      [PRODUCT_1_ID, PRODUCT_2_ID, UNSTAGED_4_ID].toSorted(),
    );
    expect(viewB.projects.map((p) => p.projectId).toSorted()).toEqual(
      [PRODUCT_3_ID, UNSTAGED_5_ID].toSorted(),
    );

    await expect(
      sectionsService.saveDraft(draftForLeadB(entryB.sectionId, viewB.version), LEAD_A_ID),
    ).rejects.toBeInstanceOf(ReportSectionAccessError);

    await saveAndSubmit(sectionsService, LEAD_A_ID, draftForLeadA(entryA.sectionId, viewA.version));
    await saveAndSubmit(sectionsService, LEAD_B_ID, draftForLeadB(entryB.sectionId, viewB.version));

    assertHeadReport(await reportService.getWeeklyReport(REPORT_ID, headSession));
  });
});
