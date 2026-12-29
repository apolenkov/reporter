import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
} from "../../../../test-utils/prisma-test-helper/prisma-test-helper";
import { AdminPrismaRepository } from "../../admin/admin.prisma-repository";
import { AdminRecordChangedError } from "../../admin-errors";

const STAGE_ID = "a0000000-0000-4000-a000-000000000702";

describe("AdminPrismaRepository (integration) — stale stage assignments", () => {
  const prisma = createTestPrisma();
  const repo = new AdminPrismaRepository(prisma as never);
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
    await prisma.stage.create({ data: { id: STAGE_ID, name: "Stale Stage" } });
  });

  afterAll(async () => {
    try {
      await cleanDatabase();
    } finally {
      await disconnectTestPrisma();
    }
  });

  const slot = () => ({ stageId: STAGE_ID, projectId: testData.project.id });

  it("lets one of two concurrent first picks win and rejects the other", async () => {
    const pick = (userId: string) =>
      repo.saveStageAssignment({ ...slot(), userId, expectedUserId: null });

    const results = await Promise.allSettled([pick(testData.head.id), pick(testData.lead.id)]);

    const rejected = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason as unknown] : [],
    );
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toBeInstanceOf(AdminRecordChangedError);
    const winner = results[0].status === "fulfilled" ? testData.head.id : testData.lead.id;
    const rows = await prisma.stageAssignment.findMany({ where: slot() });
    expect(rows.map((row) => row.userId)).toEqual([winner]);
  });

  it("restores only the object lead's draft when the final stage disappears", async () => {
    const { head, lead, report, section, project } = testData;
    const other = await prisma.reportSection.create({
      data: { reportId: report.id, authorId: head.id },
    });
    const first = await repo.saveStageAssignment({ ...slot(), userId: lead.id });
    const secondStage = await prisma.stage.create({ data: { name: "Remaining stage" } });
    const last = await repo.saveStageAssignment({
      projectId: project.id,
      stageId: secondStage.id,
      userId: head.id,
    });

    await repo.deleteStageAssignment(first.id, lead.id);
    expect(await prisma.projectStatus.count({ where: { projectId: project.id } })).toBe(0);
    await repo.deleteStageAssignment(last.id, head.id);

    const drafts = await prisma.reportSection.findMany({
      where: { reportId: report.id },
      select: {
        id: true,
        version: true,
        projectStatuses: { select: { projectId: true, status: true } },
      },
    });
    expect(drafts).toContainEqual({
      id: section.id,
      version: section.version + 1,
      projectStatuses: [{ projectId: project.id, status: null }],
    });
    expect(drafts).toContainEqual({ id: other.id, version: other.version, projectStatuses: [] });
  });

  it("keeps the newer assignee when a stale removal arrives", async () => {
    const stored = await repo.saveStageAssignment({ ...slot(), userId: testData.head.id });

    await expect(repo.deleteStageAssignment(stored.id, testData.lead.id)).rejects.toBeInstanceOf(
      AdminRecordChangedError,
    );

    const row = expectDefined(
      await prisma.stageAssignment.findUnique({ where: { id: stored.id } }),
    );
    expect(row.userId).toBe(testData.head.id);
  });
});
