import { type ReminderPolicy } from "@weeklyreport/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  seedTestData,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { AdminPrismaRepository } from "../admin/admin.prisma-repository";
import {
  holdEditableReportLock,
  waitForReportLockWaiter,
} from "../admin/admin.targeted-writes.integration.fixtures.js";
import {
  AdminGroupProductConflictError,
  AdminUserConflictError,
  AdminUserPublishedHistoryError,
} from "../admin-reopen-request-lifecycle/admin-shared";

describe("AdminPrismaRepository (integration) — targeted writes & concurrency", () => {
  const prisma = createTestPrisma();
  const repo = new AdminPrismaRepository(prisma as never);
  // Re-seeded per test after cleanDatabase, so the binding has to be mutable.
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

  // Multi-entity restore is atomic; targeted mutations never reconcile concurrent rows away.

  const NONEXISTENT_REPORT_ID = "a0000000-0000-4000-a000-0000000009ff";
  const SECOND_PROJECT_ID = "a0000000-0000-4000-a000-000000000200";
  const SECOND_RULE_ID = "a0000000-0000-4000-a000-000000000620";
  const SECOND_POLICY_ID = "a0000000-0000-4000-a000-000000000621";
  const JIT_USER_ID = "a0000000-0000-4000-a000-0000000000aa";

  const jitUserData = {
    id: JIT_USER_ID,
    email: "jit@test.local",
    name: "JIT User",
    lastName: "Jit",
    firstName: "User",
    role: "lead" as const,
    samlId: "jit-test",
  };

  it("upsertUser reports a typed conflict for a case-variant email of an existing user", async () => {
    const user = {
      name: "Case Variant",
      lastName: "Variant",
      firstName: "Case",
      middleName: null,
      position: null,
      role: "viewer" as const,
      reportingGroupId: null,
      isActive: true,
    };
    await repo.upsertUser({
      ...user,
      id: "a0000000-0000-4000-a000-0000000000ae",
      email: "Case-Variant@Test.Local",
    });

    await expect(
      repo.upsertUser({
        ...user,
        id: "a0000000-0000-4000-a000-0000000000af",
        email: "case-variant@test.local",
      }),
    ).rejects.toBeInstanceOf(AdminUserConflictError);
    expect(await prisma.user.count({ where: { email: "case-variant@test.local" } })).toBe(1);
  });

  it("a concurrently-inserted user survives an unrelated targeted edit", async () => {
    // A SAML just-in-time user lands while the admin holds a stale read; a
    // targeted project edit must not reconcile it away (it never reads users).
    const jit = await prisma.user.create({
      data: {
        ...jitUserData,
        reportingGroupId: testData.lead.reportingGroupId,
      },
    });

    await repo.upsertProject({
      id: testData.project.id,
      name: "Renamed Project",
      archived: false,
      leadId: testData.lead.id,
      leadName: "Test Lead 1",
    });

    expect(await prisma.user.findUnique({ where: { id: jit.id } })).not.toBeNull();
    const proj = expectDefined(
      await prisma.project.findUnique({ where: { id: testData.project.id } }),
    );
    expect(proj.name).toBe("Renamed Project");
  });

  it("rejects an invalid reminder cross-reference before applying user edits", async () => {
    const snapshot = await repo.getSnapshot();
    const policy: ReminderPolicy = {
      id: SECOND_POLICY_ID,
      kind: "deadline",
      offsetMinutes: -1440,
      timezone: "Europe/Moscow",
      audience: "lead-with-draft",
      active: true,
      validFrom: new Date("2026-01-01T00:00:00.000Z"),
      validUntil: null,
    };
    // The user edit must not start when a rule points outside the snapshot's
    // report set; shared validation fails before the transaction opens.
    const corrupted = {
      ...snapshot,
      users: snapshot.users.map((u) =>
        u.id === testData.lead.id
          ? {
              ...u,
              lastName: "ShouldNotPersist",
              firstName: "Lead",
              middleName: null,
            }
          : u,
      ),
      reminderRules: [
        {
          id: SECOND_RULE_ID,
          reportId: NONEXISTENT_REPORT_ID,
          policyId: SECOND_POLICY_ID,
          kind: "deadline" as const,
          fireAt: new Date("2026-04-11T09:00:00.000Z"),
          deadline: new Date("2026-04-12T09:00:00.000Z"),
          timezone: "Europe/Moscow",
          status: "active" as const,
          version: 1,
        },
      ],
      policies: [...snapshot.policies, policy],
    };

    await expect(repo.saveSnapshot(corrupted)).rejects.toThrow();

    const lead = expectDefined(await prisma.user.findUnique({ where: { id: testData.lead.id } }));
    // Untouched: a committed earlier phase would have set lastName.
    expect(lead.lastName).toBe("Test");
    expect(lead.name).toBe("Test Lead 1");
  });

  it("removeUser honors the FK-reference guard", async () => {
    // The seeded lead leads a project and authored a section → conflict,
    // and the row is retained.
    await expect(repo.removeUser(testData.lead.id)).rejects.toBeInstanceOf(AdminUserConflictError);
    expect(await prisma.user.findUnique({ where: { id: testData.lead.id } })).not.toBeNull();

    // A reference-free user IS deleted by the same call.
    const free = await prisma.user.create({
      data: {
        ...jitUserData,
        reportingGroupId: testData.lead.reportingGroupId,
      },
    });
    await repo.removeUser(free.id);
    expect(await prisma.user.findUnique({ where: { id: free.id } })).toBeNull();
  });

  it("retains a published-report publisher while allowing deactivation and snapshot export", async () => {
    const publishedAt = new Date("2026-04-12T10:00:00.000Z");
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        status: "published",
        periodState: "published",
        periodStatus: "published",
        publishedAt,
        publishedById: testData.head.id,
        publishedSnapshot: publishedSnapshotFixture({
          reportId: testData.report.id,
          periodStart: testData.report.periodStart,
          periodEnd: testData.report.periodEnd,
          deadline: testData.report.deadline,
          publishedAt,
          publishedById: testData.head.id,
          publishedByName: testData.head.name,
        }),
      },
    });

    await expect(prisma.user.delete({ where: { id: testData.head.id } })).rejects.toMatchObject({
      code: "P2003",
    });
    await expect(repo.removeUser(testData.head.id)).rejects.toBeInstanceOf(
      AdminUserPublishedHistoryError,
    );

    await repo.deactivateUser(testData.head.id);
    const snapshot = await repo.getSnapshot();
    const publisher = expectDefined(snapshot.users.find((user) => user.id === testData.head.id));
    const publishedPeriod = expectDefined(
      snapshot.periods.find((period) => period.id === testData.report.id),
    );

    expect(publisher.isActive).toBe(false);
    expect(publishedPeriod.publishedById).toBe(testData.head.id);
    expect(publishedPeriod.publishedSnapshot?.publishedById).toBe(testData.head.id);
  });

  it("removeProject archives only the named row", async () => {
    const second = await prisma.project.create({
      data: {
        id: SECOND_PROJECT_ID,
        name: "Second",
        groupId: testData.project.groupId,
        leads: { create: { leadId: testData.lead.id } },
      },
    });

    await repo.removeProject(testData.project.id);

    const archived = expectDefined(
      await prisma.project.findUnique({ where: { id: testData.project.id } }),
    );
    expect(archived.archived).toBe(true);
    const untouched = expectDefined(await prisma.project.findUnique({ where: { id: second.id } }));
    expect(untouched.archived).toBe(false);
  });

  const createStageLead = (reportingGroupId: string | null) =>
    prisma.user.create({ data: { ...jitUserData, reportingGroupId } });

  it("keeps the assigned lead when a head or another group's lead is picked", async () => {
    const group = await prisma.reportingGroup.create({ data: { name: "Other group" } });
    const outsider = await createStageLead(group.id);
    const stage = await prisma.stage.create({ data: { name: "Test Stage" } });
    const slot = { stageId: stage.id, projectId: testData.project.id };
    await repo.saveStageAssignment({ ...slot, userId: testData.lead.id });

    for (const userId of [testData.head.id, outsider.id]) {
      await expect(repo.saveStageAssignment({ ...slot, userId })).rejects.toBeInstanceOf(
        AdminGroupProductConflictError,
      );
    }
    expect(
      await prisma.stageAssignment.findMany({ where: slot, select: { userId: true } }),
    ).toEqual([{ userId: testData.lead.id }]);
  });

  it("saveStageAssignment resolves two concurrent reassigns atomically, leaving one row", async () => {
    // Concurrent first-assigns of the same stage/project must leave one row
    // (composite-unique upsert), not two creates with a raw P2002.
    const stage = await prisma.stage.create({
      data: { id: "a0000000-0000-4000-a000-000000000700", name: "Test Stage" },
    });

    const other = await createStageLead(testData.project.groupId);
    const [first, second] = await Promise.all([
      repo.saveStageAssignment({
        userId: other.id,
        stageId: stage.id,
        projectId: testData.project.id,
      }),
      repo.saveStageAssignment({
        userId: testData.lead.id,
        stageId: stage.id,
        projectId: testData.project.id,
      }),
    ]);

    expect(first.stageId).toBe(stage.id);
    expect(second.stageId).toBe(stage.id);

    const rows = await prisma.stageAssignment.findMany({
      where: { stageId: stage.id, projectId: testData.project.id },
    });
    expect(rows).toHaveLength(1);
    expect([other.id, testData.lead.id]).toContain(expectDefined(rows[0]).userId);
  });

  it("deleteStageAssignment queues behind a held editable-report lock", async () => {
    const stage = await prisma.stage.create({
      data: {
        id: "a0000000-0000-4000-a000-000000000701",
        name: "Serialization Stage",
      },
    });
    const assignment = await prisma.stageAssignment.create({
      data: {
        userId: testData.lead.id,
        stageId: stage.id,
        projectId: testData.project.id,
      },
    });
    const held = await holdEditableReportLock(prisma, testData.report.id);

    const deletion = repo.deleteStageAssignment(assignment.id);
    // Observe immediately so an early rejection cannot surface as unhandled
    // while the bounded waiter poll is still running.
    void deletion.catch(() => undefined);
    let waitFailure: Error | undefined;
    try {
      await waitForReportLockWaiter(prisma);
      // Still queued behind the held lock — the row must not be gone yet.
      expect(
        await prisma.stageAssignment.findUnique({
          where: { id: assignment.id },
        }),
      ).not.toBeNull();
    } catch (error) {
      waitFailure =
        error instanceof Error
          ? error
          : new Error("Stage-assignment lock wait failed without an Error object");
    } finally {
      held.release();
    }

    const [holderResult, deleteResult] = await Promise.allSettled([held.holder, deletion]);
    if (waitFailure !== undefined) throw waitFailure;
    expect(holderResult.status).toBe("fulfilled");
    expect(deleteResult.status).toBe("fulfilled");
    await expect(
      prisma.stageAssignment.findUnique({ where: { id: assignment.id } }),
    ).resolves.toBeNull();
  });

  it("saveStageAssignment reassign queues behind a held editable-report lock", async () => {
    const other = await createStageLead(testData.project.groupId);
    const stage = await prisma.stage.create({
      data: {
        id: "a0000000-0000-4000-a000-000000000702",
        name: "Reassign Order Stage",
      },
    });
    const assignment = await prisma.stageAssignment.create({
      data: {
        userId: testData.lead.id,
        stageId: stage.id,
        projectId: testData.project.id,
      },
    });
    const held = await holdEditableReportLock(prisma, testData.report.id);

    const reassignment = repo.saveStageAssignment({
      userId: other.id,
      stageId: stage.id,
      projectId: testData.project.id,
    });
    void reassignment.catch(() => undefined);
    let waitFailure: Error | undefined;
    try {
      await waitForReportLockWaiter(prisma);
      // Still queued — the existing row keeps its assignee.
      const row = expectDefined(
        await prisma.stageAssignment.findUnique({
          where: { id: assignment.id },
        }),
      );
      expect(row.userId).toBe(testData.lead.id);
    } catch (error) {
      waitFailure =
        error instanceof Error
          ? error
          : new Error("Stage-assignment lock wait failed without an Error object");
    } finally {
      held.release();
    }

    const [holderResult, saveResult] = await Promise.allSettled([held.holder, reassignment]);
    if (waitFailure !== undefined) throw waitFailure;
    expect(holderResult.status).toBe("fulfilled");
    expect(saveResult.status).toBe("fulfilled");
    if (saveResult.status === "fulfilled") {
      expect(saveResult.value.userId).toBe(other.id);
    }
    const row = expectDefined(
      await prisma.stageAssignment.findUnique({
        where: { id: assignment.id },
      }),
    );
    expect(row.userId).toBe(other.id);
  });
});
