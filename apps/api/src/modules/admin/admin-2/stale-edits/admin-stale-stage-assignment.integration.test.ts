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

  const anotherLead = () =>
    prisma.user.create({
      data: {
        email: "second-lead@example.test",
        samlId: "second-lead",
        name: "Second Lead",
        lastName: "Lead",
        firstName: "Second",
        role: "lead",
        reportingGroupId: testData.project.groupId,
      },
    });

  const slot = () => ({ stageId: STAGE_ID, projectId: testData.project.id });

  it("lets one of two concurrent first picks win and rejects the other", async () => {
    const other = await anotherLead();
    const pick = (userId: string) =>
      repo.saveStageAssignment({ ...slot(), userId, expectedUserId: null });

    const results = await Promise.allSettled([pick(other.id), pick(testData.lead.id)]);

    const rejected = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason as unknown] : [],
    );
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toBeInstanceOf(AdminRecordChangedError);
    const winner = results[0].status === "fulfilled" ? other.id : testData.lead.id;
    const rows = await prisma.stageAssignment.findMany({ where: slot() });
    expect(rows.map((row) => row.userId)).toEqual([winner]);
  });

  it("restores only the object lead's draft when the final stage disappears", async () => {
    const { lead, report, section, project } = testData;
    const stageLead = await anotherLead();
    const other = await prisma.reportSection.create({
      data: { reportId: report.id, authorId: stageLead.id },
    });
    const first = await repo.saveStageAssignment({ ...slot(), userId: lead.id });
    const secondStage = await prisma.stage.create({ data: { name: "Remaining stage" } });
    const last = await repo.saveStageAssignment({
      projectId: project.id,
      stageId: secondStage.id,
      userId: stageLead.id,
    });

    await repo.deleteStageAssignment(first.id, lead.id);
    expect(await prisma.projectStatus.count({ where: { projectId: project.id } })).toBe(0);
    await repo.deleteStageAssignment(last.id, stageLead.id);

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

  it("keeps an explicit weekly mark when no stage answer was saved", async () => {
    const { lead, section, project } = testData;
    const mark = await prisma.projectStatus.create({
      data: { projectId: project.id, reportSectionId: section.id, status: "green" },
    });
    const last = await repo.saveStageAssignment({ ...slot(), userId: lead.id });
    await repo.deleteStageAssignment(last.id, lead.id);
    expect(await prisma.projectStatus.findUnique({ where: { id: mark.id } })).toEqual(mark);
    const draft = await prisma.reportSection.findUniqueOrThrow({ where: { id: section.id } });
    expect(draft.version).toBe(section.version);
  });

  it("clears a saved stage projection without losing the draft note or title", async () => {
    const { lead, section, project } = testData;
    const last = await repo.saveStageAssignment({ ...slot(), userId: lead.id });
    const ids = { projectId: project.id, reportSectionId: section.id };
    // A saved staged draft contains both a stage answer and its derived project light.
    await prisma.stageStatus.create({ data: { ...ids, stageId: STAGE_ID, status: "green" } });
    await prisma.projectStatus.create({
      data: { ...ids, status: "green", note: "Draft note", titleOverride: "Local name" },
    });

    await repo.deleteStageAssignment(last.id, lead.id);

    const draft = await prisma.reportSection.findUniqueOrThrow({
      where: { id: section.id },
      select: {
        version: true,
        projectStatuses: { select: { status: true, note: true, titleOverride: true } },
      },
    });
    expect(draft).toEqual({
      version: section.version + 1,
      projectStatuses: [{ status: null, note: "Draft note", titleOverride: "Local name" }],
    });
  });

  it("keeps the newer assignee when a stale removal arrives", async () => {
    const other = await anotherLead();
    const stored = await repo.saveStageAssignment({ ...slot(), userId: other.id });

    await expect(repo.deleteStageAssignment(stored.id, testData.lead.id)).rejects.toBeInstanceOf(
      AdminRecordChangedError,
    );

    const row = expectDefined(
      await prisma.stageAssignment.findUnique({ where: { id: stored.id } }),
    );
    expect(row.userId).toBe(other.id);
  });
});
