import pg from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { requireEnv } from "../../../lib/dev-auth-fence/env.js";
import { lockUser } from "../../../lib/saml-env-keys/user-activity-assignment.js";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  assertTestDatabaseUrl,
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper.js";
import { AdminPrismaRepository } from "../admin/admin.prisma-repository.js";
import {
  LOCK_WAIT_TIMEOUT_MS,
  observeTransactionBackend,
  waitForLockWaiter,
  within,
} from "../admin-reopen-request-lifecycle/admin-reviewer-history.integration.fixtures.js";

const conflict = {
  name: "AdminUserConflictError",
  message: "This user leads a report object. Reassign it or deactivate the user.",
};

describe("removing a lead before the first report (integration)", () => {
  const prisma = createTestPrisma();
  const repo = new AdminPrismaRepository(prisma as unknown as PrismaService);
  let projectId: string;
  let groupId: string;
  let leadId: string;

  beforeEach(async () => {
    await cleanDatabase();
    const data = await seedTestData(prisma);
    projectId = data.project.id;
    groupId = expectDefined(data.lead.reportingGroupId);
    const lead = await prisma.user.create({
      data: {
        email: "new-lead@test.local",
        samlId: "new-lead",
        name: "New Lead",
        firstName: "New",
        lastName: "Lead",
        role: "lead",
        reportingGroupId: groupId,
      },
    });
    leadId = lead.id;
  });

  afterAll(async () => {
    try {
      await cleanDatabase();
    } finally {
      await disconnectTestPrisma();
    }
  });

  async function activityEdge() {
    const activity = await prisma.project.create({
      data: { groupId, name: "Release planning", jiraAccounts: [] },
    });
    return { projectId: activity.id, leadId };
  }

  it("keeps a stage owner until the assignment is removed", async () => {
    const stage = await prisma.stage.create({ data: { name: "Ownership" } });
    const where = { userId: leadId, projectId, stageId: stage.id };
    await prisma.stageAssignment.create({ data: where });
    await expect(repo.removeUser(leadId)).rejects.toMatchObject({
      name: "AdminUserConflictError",
      message: "Reassign this user's stages before deleting the user.",
    });
    expect(await prisma.stageAssignment.count({ where })).toBe(1);
    await prisma.stageAssignment.deleteMany({ where });
    await repo.removeUser(leadId);
    expect(await prisma.user.findUnique({ where: { id: leadId } })).toBeNull();
  });

  it("retains the lead of a project with no weekly entries", async () => {
    const project = await prisma.project.create({
      data: { name: "New project", leads: { create: { leadId } } },
    });
    await expect(repo.removeUser(leadId)).rejects.toMatchObject(conflict);
    expect(await prisma.project.findUnique({ where: { id: project.id } })).toEqual(project);
    expect(await prisma.user.findUnique({ where: { id: leadId } })).not.toBeNull();
  });

  it("keeps the activity assignment and allows deletion after detach", async () => {
    const where = await activityEdge();
    await prisma.projectLead.create({ data: where });
    await expect(repo.removeUser(leadId)).rejects.toMatchObject(conflict);
    expect(await prisma.user.findUnique({ where: { id: leadId } })).not.toBeNull();
    expect(await prisma.projectLead.count({ where })).toBe(1);
    await prisma.projectLead.deleteMany({ where });
    await repo.removeUser(leadId);
    expect(await prisma.user.findUnique({ where: { id: leadId } })).toBeNull();
  });

  it("rechecks an assignment committed while deletion waits on its user lock", async () => {
    const where = await activityEdge();
    const url = requireEnv(process.env, "E2E_DATABASE_URL");
    assertTestDatabaseUrl(url);
    const oracle = new pg.Client({ connectionString: url });
    const observed = Promise.withResolvers<number>();
    const deleting = new AdminPrismaRepository(observeTransactionBackend(prisma, observed));
    let removal: Promise<void> | undefined;
    try {
      await oracle.connect();
      await prisma.$transaction(
        async (tx) => {
          const rows = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid()::int AS pid`;
          await lockUser(tx, leadId);
          await tx.projectLead.create({ data: where });
          removal = deleting.removeUser(leadId);
          void removal.catch(() => undefined);
          const waiting = await within(observed.promise, LOCK_WAIT_TIMEOUT_MS, "deleting user");
          await waitForLockWaiter(oracle, waiting, expectDefined(rows[0]).pid);
        },
        { timeout: LOCK_WAIT_TIMEOUT_MS },
      );
      await expect(expectDefined(removal)).rejects.toMatchObject(conflict);
    } finally {
      await oracle.end();
      await removal?.catch(() => undefined);
    }
    expect(await prisma.user.findUnique({ where: { id: leadId } })).not.toBeNull();
    expect(await prisma.projectLead.count({ where })).toBe(1);
  }, 30_000);
});
