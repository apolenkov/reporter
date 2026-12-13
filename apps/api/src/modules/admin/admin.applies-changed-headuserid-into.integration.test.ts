import { type ReminderQueuePayload } from "@weeklyreport/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createNullLogger } from "../../lib/logger";
import { expectDefined } from "../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
  TEST_IDS,
} from "../../test-utils/prisma-test-helper";
import {
  RemindersPrismaRepository,
  RemindersService,
} from "../reminders/index.js";
import { AdminPrismaRepository } from "./admin.prisma-repository";
import { AdminSnapshotConflictError } from "./admin-shared.js";

describe("AdminPrismaRepository (integration)", () => {
  const prisma = createTestPrisma();
  const repo = new AdminPrismaRepository(prisma as never);
  // Re-seeded per test after cleanDatabase, so the binding has to be mutable.
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  it("applies a changed headUserId into an existing DB on restore", async () => {
    // Start with the head user leading the group, in the live DB.
    await prisma.reportingGroup.update({
      where: { id: TEST_IDS.group },
      data: { headUserId: testData.head.id },
    });

    // Add a second eligible head rather than promoting the product lead. A
    // lead role is required by the product ownership graph, so promoting the
    // existing project lead would intentionally make the final graph invalid.
    const alternateHeadId = "a0000000-0000-4000-a000-000000000098";
    await prisma.user.create({
      data: {
        id: alternateHeadId,
        email: "alternate-head@test.local",
        name: "Alternate Head",
        lastName: "Alternate",
        firstName: "Head",
        role: "head",
        samlId: "alternate-head-test",
        reportingGroupId: TEST_IDS.group,
      },
    });

    const snapshot = await repo.getSnapshot();
    const groups = snapshot.groups.map((g) =>
      g.id === TEST_IDS.group ? { ...g, headUserId: alternateHeadId } : g,
    );

    await repo.saveSnapshot({ ...snapshot, groups });

    const restored = await repo.getSnapshot();
    const group = expectDefined(
      restored.groups.find((g) => g.id === TEST_IDS.group),
    );
    expect(group.headUserId).toBe(alternateHeadId);
  });

  // Restore must carry rule.policyId so derived rules stay attached to policies.
  it("preserves a reminder rule's policyId through a getSnapshot -> saveSnapshot restore", async () => {
    const policyId = "d1111111-1111-4111-8111-111111111111";
    const ruleId = "d2222222-2222-4222-8222-222222222222";

    await prisma.reminderPolicy.create({
      data: {
        id: policyId,
        kind: "deadline",
        offsetMinutes: -1440,
        timezone: "Europe/Moscow",
        audience: "LEAD_WITH_DRAFT",
        active: true,
        validFrom: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    await prisma.reminderRule.create({
      data: {
        id: ruleId,
        policyId,
        kind: "deadline",
        fireAt: new Date("2026-04-10T00:00:00.000Z"),
        deadline: expectDefined(testData.report.deadline),
        timezone: "Europe/Moscow",
        status: "active",
        version: 1,
        reportId: testData.report.id,
      },
    });

    const snapshot = await repo.getSnapshot();
    // Drop both so a fresh-DB restore must re-create policy before the rule FK.
    await prisma.reminderRule.delete({ where: { id: ruleId } });
    await prisma.reminderPolicy.delete({ where: { id: policyId } });

    await repo.saveSnapshot(snapshot);

    const restored = expectDefined(
      await prisma.reminderRule.findUnique({ where: { id: ruleId } }),
    );
    expect(restored.policyId).toBe(policyId);
    const restoredPolicy = expectDefined(
      await prisma.reminderPolicy.findUnique({ where: { id: policyId } }),
    );
    expect(restoredPolicy.audience).toBe("LEAD_WITH_DRAFT");

    // UPDATE branch: point the live row at another valid policy, then confirm
    // restore re-attaches the snapshot policy without an orphan state.
    const otherPolicyId = "d1111111-1111-4111-8111-111111111112";
    await prisma.reminderPolicy.create({
      data: {
        id: otherPolicyId,
        kind: "deadline",
        offsetMinutes: -720,
        timezone: "Europe/Moscow",
        audience: "LEAD_WITH_DRAFT",
        active: true,
        validFrom: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    await prisma.reminderRule.update({
      where: { id: ruleId },
      data: { policyId: otherPolicyId },
    });
    await repo.saveSnapshot(snapshot);
    const reRestored = expectDefined(
      await prisma.reminderRule.findUnique({ where: { id: ruleId } }),
    );
    expect(reRestored.policyId).toBe(policyId);
  });

  it("restores sent and queued reminder executions without rescheduling or payload drift", async () => {
    const policyId = "d6666666-6666-4666-8666-666666666666";
    const ruleId = "d7777777-7777-4777-8777-777777777777";
    const sentExecutionId = "d8888888-8888-4888-8888-888888888888";
    const queuedExecutionId = "d9999999-9999-4999-8999-999999999999";
    const fireAt = new Date("2026-04-11T09:00:00.000Z");
    const sentAt = new Date("2026-04-11T09:01:00.000Z");
    const sentCreatedAt = new Date("2026-04-11T08:58:00.000Z");
    const sentUpdatedAt = new Date("2026-04-11T09:01:00.000Z");
    const queuedCreatedAt = new Date("2026-04-11T08:59:00.000Z");
    const queuedUpdatedAt = new Date("2026-04-11T08:59:30.000Z");
    const reportDeadline = expectDefined(testData.report.deadline);
    const payload: ReminderQueuePayload = {
      contractVersion: 1,
      kind: "deadline",
      cycleDate: "2026-04-11",
      leadName: "Test Lead 1",
      reportPeriod: "2026-04-06 → 2026-04-12",
      deadlineIso: reportDeadline.toISOString(),
      sectionUrl: `https://example.test/lead/report/${testData.report.id}`,
      organization: {
        shortName: "Demo",
        fullName: "Example Software Department",
      },
    };
    const sentRecipient = "sent@test.local";
    const queuedRecipient = "queued@test.local";
    const dedupeKey = (recipientEmail: string) =>
      `${ruleId}:deadline:2026-04-11:${recipientEmail}`;

    await prisma.reminderPolicy.create({
      data: {
        id: policyId,
        kind: "deadline",
        offsetMinutes: 540,
        timezone: "Europe/Moscow",
        audience: "LEAD_WITH_DRAFT",
        active: true,
        validFrom: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    await prisma.reminderRule.create({
      data: {
        id: ruleId,
        reportId: testData.report.id,
        policyId,
        kind: "deadline",
        fireAt,
        deadline: reportDeadline,
        timezone: "Europe/Moscow",
        status: "active",
        version: 1,
      },
    });
    await prisma.reminderExecution.createMany({
      data: [
        {
          id: sentExecutionId,
          ruleId,
          recipientEmail: sentRecipient,
          dedupeKey: dedupeKey(sentRecipient),
          status: "sent",
          sentAt,
          error: null,
          queuePayload: payload,
          createdAt: sentCreatedAt,
          updatedAt: sentUpdatedAt,
        },
        {
          id: queuedExecutionId,
          ruleId,
          recipientEmail: queuedRecipient,
          dedupeKey: dedupeKey(queuedRecipient),
          status: "pending",
          sentAt: null,
          error: null,
          queuePayload: payload,
          createdAt: queuedCreatedAt,
          updatedAt: queuedUpdatedAt,
        },
      ],
    });

    const snapshot = await repo.getSnapshot();
    await prisma.reminderRule.delete({ where: { id: ruleId } });
    expect(await prisma.reminderExecution.count({ where: { ruleId } })).toBe(0);

    await repo.saveSnapshot(snapshot);

    const [restoredSent, restoredQueued] = await Promise.all([
      prisma.reminderExecution.findUniqueOrThrow({
        where: { id: sentExecutionId },
      }),
      prisma.reminderExecution.findUniqueOrThrow({
        where: { id: queuedExecutionId },
      }),
    ]);
    expect(restoredSent).toMatchObject({
      ruleId,
      recipientEmail: sentRecipient,
      dedupeKey: dedupeKey(sentRecipient),
      status: "sent",
      sentAt,
      error: null,
      queuePayload: payload,
      createdAt: sentCreatedAt,
      updatedAt: sentUpdatedAt,
    });
    expect(restoredQueued).toMatchObject({
      ruleId,
      recipientEmail: queuedRecipient,
      dedupeKey: dedupeKey(queuedRecipient),
      status: "pending",
      sentAt: null,
      error: null,
      queuePayload: payload,
      createdAt: queuedCreatedAt,
      updatedAt: queuedUpdatedAt,
    });

    const enqueued: unknown[] = [];
    const reminders = new RemindersService(
      new RemindersPrismaRepository(prisma as never),
      createNullLogger(),
      {
        enqueue: (...args: unknown[]) => {
          enqueued.push(args);
          return Promise.resolve();
        },
      },
    );
    const duplicate = await reminders.requestReminderExecution(
      ruleId,
      sentRecipient,
      {
        kind: payload.kind,
        cycleDate: payload.cycleDate,
        leadName: payload.leadName,
        reportPeriod: payload.reportPeriod,
        deadlineIso: payload.deadlineIso,
        sectionUrl: payload.sectionUrl,
        organization: payload.organization,
      },
    );
    expect(duplicate).toMatchObject({ id: sentExecutionId, status: "sent" });
    expect(enqueued).toHaveLength(0);

    // A timestamp alone is not authority to unclaim an in-flight delivery:
    // sending -> queued could duplicate SMTP after restore.
    const liveSendingUpdatedAt = new Date("2026-04-11T09:00:00.000Z");
    await prisma.reminderExecution.update({
      where: { id: queuedExecutionId },
      data: { status: "sending", updatedAt: liveSendingUpdatedAt },
    });
    const newerQueuedSnapshot = {
      ...snapshot,
      reminderExecutions: snapshot.reminderExecutions.map((execution) =>
        execution.id === queuedExecutionId
          ? {
              ...execution,
              updatedAt: new Date("2026-04-11T09:01:00.000Z"),
            }
          : execution,
      ),
    };
    await expect(repo.saveSnapshot(newerQueuedSnapshot)).rejects.toBeInstanceOf(
      AdminSnapshotConflictError,
    );
    expect(
      await prisma.reminderExecution.findUniqueOrThrow({
        where: { id: queuedExecutionId },
      }),
    ).toMatchObject({ status: "sending", updatedAt: liveSendingUpdatedAt });

    const nextFireAt = new Date("2026-04-12T09:00:00.000Z");
    const incompatibleRuleSnapshot = {
      ...snapshot,
      reminderRules: snapshot.reminderRules.map((rule) =>
        rule.id === ruleId ? { ...rule, fireAt: nextFireAt } : rule,
      ),
      // Keep the deliberately incompatible rule internally coherent with the
      // supplied snapshot policy; the live retained execution is what must
      // produce AdminSnapshotConflictError, not schema-level rejection.
      policies: snapshot.policies.map((policy) =>
        policy.id === policyId ? { ...policy, offsetMinutes: 1980 } : policy,
      ),
      reminderExecutions: snapshot.reminderExecutions.map((execution) =>
        execution.ruleId === ruleId
          ? {
              ...execution,
              scheduledFor: nextFireAt,
              dedupeKey: `${ruleId}:deadline:2026-04-12:${execution.recipientEmail}`,
              queuePayload: {
                ...execution.queuePayload,
                cycleDate: "2026-04-12" as const,
              },
            }
          : execution,
      ),
    };
    await expect(
      repo.saveSnapshot(incompatibleRuleSnapshot),
    ).rejects.toBeInstanceOf(AdminSnapshotConflictError);
    expect(
      await prisma.reminderRule.findUniqueOrThrow({ where: { id: ruleId } }),
    ).toMatchObject({ fireAt });

    // The live worker advances the row after the old queued snapshot was
    // captured. Reapplying that stale snapshot must retain the terminal row.
    const liveQueuedSentAt = new Date("2026-04-11T09:02:00.000Z");
    const liveQueuedUpdatedAt = new Date("2026-04-11T09:03:00.000Z");
    await prisma.reminderExecution.update({
      where: { id: queuedExecutionId },
      data: {
        status: "sent",
        sentAt: liveQueuedSentAt,
        updatedAt: liveQueuedUpdatedAt,
      },
    });
    await repo.saveSnapshot(snapshot);
    expect(
      await prisma.reminderExecution.findUniqueOrThrow({
        where: { id: queuedExecutionId },
      }),
    ).toMatchObject({
      status: "sent",
      sentAt: liveQueuedSentAt,
      updatedAt: liveQueuedUpdatedAt,
    });
    const staleDuplicate = await reminders.requestReminderExecution(
      ruleId,
      queuedRecipient,
      {
        kind: payload.kind,
        cycleDate: payload.cycleDate,
        leadName: payload.leadName,
        reportPeriod: payload.reportPeriod,
        deadlineIso: payload.deadlineIso,
        sectionUrl: payload.sectionUrl,
        organization: payload.organization,
      },
    );
    expect(staleDuplicate).toMatchObject({
      id: queuedExecutionId,
      status: "sent",
    });
    expect(enqueued).toHaveLength(0);

    await prisma.reminderExecution.update({
      where: { id: queuedExecutionId },
      data: {
        queuePayload: { ...payload, leadName: "Conflicting Live Lead" },
      },
    });
    await expect(repo.saveSnapshot(snapshot)).rejects.toBeInstanceOf(
      AdminSnapshotConflictError,
    );
  });
});
