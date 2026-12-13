import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { expectDefined } from "../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
  TEST_IDS,
} from "../../test-utils/prisma-test-helper";
import { PeriodPrismaRepository } from "../period/test-seams/index.js";
import { WeeklyReportPrismaRepository } from "../weekly-report/weekly-report.prisma-repository.js";
import { ArchivePrismaRepository } from "./archive.prisma-repository";
import type { ArchiveScopeSession } from "./archive.service.js";

describe("ArchivePrismaRepository (integration)", () => {
  const prisma = createTestPrisma();
  let repo: ArchivePrismaRepository;
  let periodRepo: PeriodPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  const adminSession: ArchiveScopeSession = {
    role: "admin",
    viewerGroupAccess: [],
  };

  beforeAll(() => {
    repo = new ArchivePrismaRepository(prisma as never);
    periodRepo = new PeriodPrismaRepository(
      prisma as never,
      new WeeklyReportPrismaRepository(prisma as never),
    );
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  it("rejects a malformed pagination cursor instead of silently restarting", async () => {
    // A present-but-undecodable cursor must fail loud (400), not degrade to a
    // first-page read that could loop a client resending the bad token.
    const malformed = Buffer.from("not-a-keyset-token", "utf8").toString(
      "base64",
    );
    await expect(
      repo.listArchiveReports(
        { limit: 2, cursor: malformed },
        undefined,
        adminSession,
      ),
    ).rejects.toThrow("Malformed archive pagination cursor");
  });

  const groupBId = "a0000000-0000-4000-a000-000000000b01";
  const leadBId = "a0000000-0000-4000-a000-000000000b02";
  const sessionA: ArchiveScopeSession = {
    role: "lead",
    reportingGroupId: TEST_IDS.group,
  };
  const sessionB: ArchiveScopeSession = {
    role: "head",
    reportingGroupId: groupBId,
  };

  // The second group is red while the seeded group is green, so a scoped read
  // must derive its portfolio from only the caller's group.
  async function seedCrossGroupSections(): Promise<{ sectionBId: string }> {
    const projectBId = "a0000000-0000-4000-a000-000000000b03";
    const stageAId = "a0000000-0000-4000-a000-000000000b04";
    const stageBId = "a0000000-0000-4000-a000-000000000b05";

    await prisma.reportingGroup.create({
      data: { id: groupBId, name: "Group B", description: null },
    });
    await prisma.user.create({
      data: {
        id: leadBId,
        email: "lead-b-archive@test.local",
        name: "Lead B Archive",
        lastName: "Lead",
        firstName: "B",
        role: "lead",
        samlId: "lead-b-archive",
        reportingGroupId: groupBId,
      },
    });
    await prisma.project.create({
      data: { id: projectBId, name: "Project B", leadId: leadBId },
    });
    await prisma.groupProduct.create({
      data: { groupId: groupBId, productId: projectBId },
    });
    const sectionB = await prisma.reportSection.create({
      data: {
        reportId: testData.report.id,
        authorId: leadBId,
        status: "submitted",
      },
    });
    await prisma.stage.createMany({
      data: [
        { id: stageAId, name: "Stage A", sortOrder: 1 },
        { id: stageBId, name: "Stage B", sortOrder: 2 },
      ],
    });

    // Group A: owned stage + a green ProjectStatus, no covering risk → green.
    await prisma.stageAssignment.create({
      data: {
        userId: testData.lead.id,
        projectId: testData.project.id,
        stageId: stageAId,
      },
    });
    await prisma.projectStatus.create({
      data: {
        reportSectionId: testData.section.id,
        projectId: testData.project.id,
        status: "green",
      },
    });

    // Group B: owned stage floored by a blocked own risk → red.
    await prisma.stageAssignment.create({
      data: { userId: leadBId, projectId: projectBId, stageId: stageBId },
    });
    await prisma.risk.create({
      data: {
        reportSectionId: sectionB.id,
        projectId: projectBId,
        risk: "Blocking risk",
        impact: "High",
        mitigation: "None",
        severity: "blocked",
        // Keep the risk scoped to the stage owned by this product.  The
        // current-only contract does not treat a differently named stage as a
        // portfolio-wide risk.
        stageNames: ["Stage B"],
      },
    });

    return { sectionBId: sectionB.id };
  }

  it("snapshot path: a group-scoped session reads only its own group's sections and portfolio", async () => {
    const { sectionBId } = await seedCrossGroupSections();
    // Publish to persist a snapshot spanning BOTH groups, then archive it.
    const expected = await periodRepo.getReportById(testData.report.id);
    if (!expected)
      throw new Error(`fixture report ${testData.report.id} was not found`);
    await periodRepo.publishPeriod(
      testData.report.id,
      testData.head.id,
      expected,
    );
    await prisma.report.update({
      where: { id: testData.report.id },
      data: { archived: true, periodState: "archived" },
    });

    const detailA = await repo.getArchiveReport(
      testData.report.id,
      undefined,
      sessionA,
    );
    expect(detailA.detail).not.toBeNull();
    expect(expectDefined(detailA.detail).report.sections).toHaveLength(1);
    expect(
      expectDefined(expectDefined(detailA.detail).report.sections[0])
        .reportSectionId,
    ).toBe(testData.section.id);
    expect(expectDefined(detailA.detail).report.portfolioOverview.status).toBe(
      "green",
    );
    expect(expectDefined(detailA.detail).summary.portfolioStatus).toBe("green");

    // The list path recomputes the summary from the same scoped snapshot.
    const listA = await repo.listArchiveReports(undefined, undefined, sessionA);
    expect(
      expectDefined(listA.items.find((r) => r.reportId === testData.report.id))
        .portfolioStatus,
    ).toBe("green");

    // Symmetric: a session scoped to group B sees only group B's red section.
    const detailB = await repo.getArchiveReport(
      testData.report.id,
      undefined,
      sessionB,
    );
    expect(expectDefined(detailB.detail).report.sections).toHaveLength(1);
    expect(
      expectDefined(expectDefined(detailB.detail).report.sections[0])
        .reportSectionId,
    ).toBe(sectionBId);
    expect(expectDefined(detailB.detail).report.portfolioOverview.status).toBe(
      "red",
    );
  });

  it("rejects publishing a scoped archive row without a snapshot", async () => {
    await seedCrossGroupSections();
    await expect(
      prisma.report.update({
        where: { id: testData.report.id },
        data: {
          status: "published",
          publishedAt: new Date("2026-04-12T10:00:00.000Z"),
          publishedById: testData.head.id,
          archived: true,
          periodState: "archived",
          periodStatus: "published",
        },
      }),
    ).rejects.toThrow(/Report_published_requires_snapshot/);
    await expect(
      prisma.report.findUnique({ where: { id: testData.report.id } }),
    ).resolves.toMatchObject({ status: "draft", publishedSnapshot: null });
  });
});
