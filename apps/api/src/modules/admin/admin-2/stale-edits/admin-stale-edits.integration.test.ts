import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
  TEST_IDS,
} from "../../../../test-utils/prisma-test-helper/prisma-test-helper";
import { ProjectActivityConflictError } from "../../../project-activity/project-activity.errors";
import { ProjectActivityPrismaRepository } from "../../../project-activity/project-activity.prisma-repository";
import { AdminPrismaRepository } from "../../admin/admin.prisma-repository";
import { AdminRecordChangedError } from "../../admin-errors";

function settledKinds(results: readonly PromiseSettledResult<unknown>[]): {
  readonly fulfilled: number;
  readonly rejected: readonly unknown[];
} {
  return {
    fulfilled: results.filter((result) => result.status === "fulfilled").length,
    rejected: results.flatMap((result) =>
      result.status === "rejected" ? [result.reason as unknown] : [],
    ),
  };
}

describe("AdminPrismaRepository (integration) — stale admin edits", () => {
  const prisma = createTestPrisma();
  const repo = new AdminPrismaRepository(prisma as never);
  const activityRepo = new ProjectActivityPrismaRepository(prisma as never);
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    try {
      await cleanDatabase();
    } finally {
      await disconnectTestPrisma();
    }
  });

  it("lets one of two concurrent user edits win and rejects the stale one", async () => {
    const before = expectDefined(await prisma.user.findUnique({ where: { id: testData.lead.id } }));
    const input = (lastName: string) => ({
      id: before.id,
      email: before.email,
      name: before.name,
      lastName,
      firstName: before.firstName,
      middleName: before.middleName,
      position: before.position,
      role: before.role,
      reportingGroupId: before.reportingGroupId,
      isActive: before.isActive,
      expectedUpdatedAt: before.updatedAt,
    });

    const results = await Promise.allSettled([
      repo.upsertUser(input("First")),
      repo.upsertUser(input("Second")),
    ]);
    const outcome = settledKinds(results);
    expect(outcome.fulfilled).toBe(1);
    expect(outcome.rejected).toHaveLength(1);
    expect(outcome.rejected[0]).toBeInstanceOf(AdminRecordChangedError);
    expect((outcome.rejected[0] as Error).message).toBe(ADMIN_RECORD_CHANGED_MESSAGE);

    const winner = results[0].status === "fulfilled" ? "First" : "Second";
    const stored = expectDefined(await prisma.user.findUnique({ where: { id: testData.lead.id } }));
    expect(stored.lastName).toBe(winner);

    await repo.upsertUser({ ...input("Fresh"), expectedUpdatedAt: stored.updatedAt });
    const fresh = expectDefined(await prisma.user.findUnique({ where: { id: testData.lead.id } }));
    expect(fresh.lastName).toBe("Fresh");
  });

  it("lets one of two concurrent group edits win and rejects the stale one", async () => {
    const before = expectDefined(
      await prisma.reportingGroup.findUnique({ where: { id: TEST_IDS.group } }),
    );
    const input = (name: string) => ({
      id: before.id,
      name,
      description: before.description,
      archived: before.archived,
      headUserId: before.headUserId,
      expectedUpdatedAt: before.updatedAt,
    });

    const results = await Promise.allSettled([
      repo.saveReportingGroup(input("Alpha")),
      repo.saveReportingGroup(input("Beta")),
    ]);
    const outcome = settledKinds(results);
    expect(outcome.fulfilled).toBe(1);
    expect(outcome.rejected[0]).toBeInstanceOf(AdminRecordChangedError);

    const winner = results[0].status === "fulfilled" ? "Alpha" : "Beta";
    const stored = expectDefined(
      await prisma.reportingGroup.findUnique({ where: { id: TEST_IDS.group } }),
    );
    expect(stored.name).toBe(winner);

    await repo.saveReportingGroup({ ...input("Fresh"), expectedUpdatedAt: stored.updatedAt });
    const fresh = expectDefined(
      await prisma.reportingGroup.findUnique({ where: { id: TEST_IDS.group } }),
    );
    expect(fresh.name).toBe("Fresh");
  });

  it("lets one of two concurrent product edits win and rejects the stale one", async () => {
    const before = testData.project;
    const input = (name: string) => ({
      id: before.id,
      name,
      archived: false,
      leadId: before.leadId,
      leadName: testData.lead.name,
      expectedUpdatedAt: before.updatedAt,
    });

    const results = await Promise.allSettled([
      repo.upsertProject(input("Alpha")),
      repo.upsertProject(input("Beta")),
    ]);
    const outcome = settledKinds(results);
    expect(outcome.fulfilled).toBe(1);
    expect(outcome.rejected[0]).toBeInstanceOf(AdminRecordChangedError);

    const winner = results[0].status === "fulfilled" ? "Alpha" : "Beta";
    const stored = expectDefined(
      await prisma.project.findUnique({ where: { id: TEST_IDS.project } }),
    );
    expect(stored.name).toBe(winner);

    await repo.upsertProject({ ...input("Fresh"), expectedUpdatedAt: stored.updatedAt });
    const fresh = expectDefined(
      await prisma.project.findUnique({ where: { id: TEST_IDS.project } }),
    );
    expect(fresh.name).toBe("Fresh");
  });

  it("lets one of two concurrent activity edits win and rejects the stale one", async () => {
    const activityId = "55555555-5555-4555-8555-555555555555";
    const before = await prisma.projectActivity.create({
      data: { id: activityId, name: "Activity", groupId: TEST_IDS.group, jiraAccounts: [] },
    });
    const input = (name: string) => ({
      id: activityId,
      name,
      groupId: before.groupId,
      linkedProductIds: [],
      jiraAccounts: [],
      expectedUpdatedAt: before.updatedAt,
    });

    const results = await Promise.allSettled([
      activityRepo.update(input("Alpha")),
      activityRepo.update(input("Beta")),
    ]);
    const outcome = settledKinds(results);
    expect(outcome.fulfilled).toBe(1);
    expect(outcome.rejected[0]).toBeInstanceOf(ProjectActivityConflictError);
    expect((outcome.rejected[0] as Error).message).toBe(ADMIN_RECORD_CHANGED_MESSAGE);

    const winner = results[0].status === "fulfilled" ? "Alpha" : "Beta";
    const stored = expectDefined(
      await prisma.projectActivity.findUnique({ where: { id: activityId } }),
    );
    expect(stored.name).toBe(winner);

    await activityRepo.update({ ...input("Fresh"), expectedUpdatedAt: stored.updatedAt });
    const fresh = expectDefined(
      await prisma.projectActivity.findUnique({ where: { id: activityId } }),
    );
    expect(fresh.name).toBe("Fresh");
  });
});
