import {
  type ReminderPolicy,
  type ReminderQueuePayload,
} from "@weeklyreport/shared";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
} from "../../test-utils/prisma-test-helper";
import { PolicyApplicatorService } from "../reminders/index.js";
import { AdminPrismaRepository } from "./admin.prisma-repository";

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

  it("round-trips a sent execution after the report schedule and policy kind change", async () => {
    const policyId = "d6666666-6666-4666-8666-666666666667";
    const historicalRuleId = "d7777777-7777-4777-8777-777777777778";
    const currentRuleId = "d7777777-7777-4777-8777-777777777779";
    const executionId = "d8888888-8888-4888-8888-888888888889";
    const historicalDeadline = expectDefined(testData.report.deadline);
    const currentDeadline = new Date("2026-04-12T12:00:00.000Z");
    const recipientEmail = "historical@test.local";
    const payload: ReminderQueuePayload = {
      contractVersion: 1,
      kind: "deadline",
      cycleDate: "2026-04-11",
      leadName: "Historical Lead",
      reportPeriod: "2026-04-07 → 2026-04-13",
      deadlineIso: historicalDeadline.toISOString(),
      sectionUrl: `https://example.test/lead/report/${testData.report.id}`,
      organization: {
        shortName: "Demo",
        fullName: "Example Software Department",
      },
    };

    await prisma.reminderPolicy.create({
      data: {
        id: policyId,
        kind: "deadline",
        offsetMinutes: 0,
        timezone: "Europe/Moscow",
        audience: "LEAD_WITH_DRAFT",
        active: true,
        validFrom: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    await prisma.reminderRule.create({
      data: {
        id: historicalRuleId,
        reportId: testData.report.id,
        policyId,
        kind: "deadline",
        fireAt: historicalDeadline,
        deadline: historicalDeadline,
        timezone: "Europe/Moscow",
        status: "active",
        version: 1,
      },
    });
    await prisma.reminderExecution.create({
      data: {
        id: executionId,
        ruleId: historicalRuleId,
        recipientEmail,
        dedupeKey: `${historicalRuleId}:deadline:2026-04-11:${recipientEmail}`,
        status: "sent",
        sentAt: new Date("2026-04-11T00:01:00.000Z"),
        error: null,
        queuePayload: payload,
        createdAt: new Date("2026-04-10T23:59:00.000Z"),
        updatedAt: new Date("2026-04-11T00:01:00.000Z"),
      },
    });

    await prisma.reminderRule.update({
      where: { id: historicalRuleId },
      data: { status: "paused" },
    });
    await prisma.report.update({
      where: { id: testData.report.id },
      data: { deadline: currentDeadline },
    });
    await prisma.reminderPolicy.update({
      where: { id: policyId },
      data: { kind: "escalation", audience: "HEAD_OF_LATE" },
    });
    await prisma.reminderRule.create({
      data: {
        id: currentRuleId,
        reportId: testData.report.id,
        policyId,
        kind: "escalation",
        fireAt: currentDeadline,
        deadline: currentDeadline,
        timezone: "Europe/Moscow",
        status: "active",
        version: 2,
      },
    });

    const snapshot = await repo.getSnapshot();
    await prisma.reminderPolicy.delete({ where: { id: policyId } });
    await repo.saveSnapshot(snapshot);

    const [restoredHistoricalRule, restoredCurrentRule, restoredExecution] =
      await Promise.all([
        prisma.reminderRule.findUniqueOrThrow({
          where: { id: historicalRuleId },
        }),
        prisma.reminderRule.findUniqueOrThrow({ where: { id: currentRuleId } }),
        prisma.reminderExecution.findUniqueOrThrow({
          where: { id: executionId },
        }),
      ]);
    expect(restoredHistoricalRule).toMatchObject({
      kind: "deadline",
      deadline: historicalDeadline,
      fireAt: historicalDeadline,
      status: "paused",
      version: 1,
    });
    expect(restoredCurrentRule).toMatchObject({
      kind: "escalation",
      deadline: currentDeadline,
      fireAt: currentDeadline,
      status: "active",
      version: 2,
    });
    expect(restoredExecution).toMatchObject({
      ruleId: historicalRuleId,
      status: "sent",
      queuePayload: payload,
    });
  });

  // Post-commit applicator must not re-materialize an inactive policy's pair.
  it("fresh-DB restore keeps an inactive policy's rule paused", async () => {
    const policyId = "d3333333-3333-4333-8333-333333333333";
    const ruleId = "d4444444-4444-4444-8444-444444444444";
    const periodId = "d5555555-5555-4555-8555-555555555555";

    await prisma.report.create({
      data: {
        id: periodId,
        periodStart: new Date("2026-03-02"),
        periodEnd: new Date("2026-03-08"),
        deadline: new Date("2026-03-06T15:00:00.000Z"),
        status: "draft",
      },
    });
    await prisma.reminderPolicy.create({
      data: {
        id: policyId,
        kind: "deadline",
        offsetMinutes: -1440,
        timezone: "Europe/Moscow",
        audience: "LEAD_WITH_DRAFT",
        active: false,
        validFrom: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    await prisma.reminderRule.create({
      data: {
        id: ruleId,
        policyId,
        kind: "deadline",
        fireAt: new Date("2026-03-05T15:00:00.000Z"),
        deadline: new Date("2026-03-06T15:00:00.000Z"),
        timezone: "Europe/Moscow",
        status: "paused",
        version: 1,
        reportId: periodId,
      },
    });

    const applicatorRepo = new AdminPrismaRepository(
      prisma as never,
      new PolicyApplicatorService(prisma as never),
    );
    const snapshot = await applicatorRepo.getSnapshot();
    // Fresh-DB path: everything the snapshot carries is absent pre-restore,
    // so the period counts as newly created and the applicator runs.
    await prisma.reminderRule.delete({ where: { id: ruleId } });
    await prisma.reminderPolicy.delete({ where: { id: policyId } });
    await prisma.report.delete({ where: { id: periodId } });

    await applicatorRepo.saveSnapshot(snapshot);

    const restored = expectDefined(
      await prisma.reminderRule.findUnique({ where: { id: ruleId } }),
    );
    expect(restored.status).toBe("paused");
    expect(restored.fireAt).toEqual(new Date("2026-03-05T15:00:00.000Z"));
    // And no duplicate derived rule was materialized for the same pair.
    const pairRules = await prisma.reminderRule.findMany({
      where: { reportId: periodId, policyId },
    });
    expect(pairRules).toHaveLength(1);
  });

  it("restoring an inactive policy pauses a retained rule omitted from the snapshot", async () => {
    const policyId = "d3333333-3333-4333-8333-333333333334";
    const ruleId = "d4444444-4444-4444-8444-444444444445";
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

    await repo.saveSnapshot({
      ...snapshot,
      policies: snapshot.policies.map((policy) =>
        policy.id === policyId ? { ...policy, active: false } : policy,
      ),
      reminderRules: snapshot.reminderRules.filter(
        (rule) => rule.id !== ruleId,
      ),
    });

    expect(
      await prisma.reminderRule.findUniqueOrThrow({ where: { id: ruleId } }),
    ).toMatchObject({ status: "paused", policyId });
  });

  it("attachProductToGroup rejects moving a product from another group", async () => {
    await prisma.groupProduct.deleteMany({});
    const leadGroupId = expectDefined(testData.lead.reportingGroupId);
    const otherGroup = await prisma.reportingGroup.create({
      data: {
        id: "a0000000-0000-4000-a000-000000000301",
        name: "Other Group",
        description: null,
      },
    });

    await repo.attachProductToGroup({
      groupId: leadGroupId,
      productId: testData.project.id,
    });

    await expect(
      repo.attachProductToGroup({
        groupId: otherGroup.id,
        productId: testData.project.id,
      }),
    ).rejects.toThrow(/already attached to Test Group/);

    const groups = await repo.listProductGroups(testData.project.id);
    expect(groups.map((g) => g.id)).toEqual([testData.lead.reportingGroupId]);
  });

  // Policy active cascades to derived rules; pause toggle lives on the policy only.
  describe("reminder policy active flag cascades to derived rule status", () => {
    const policyId = "c1111111-1111-4111-8111-111111111111";
    const ruleId = "c2222222-2222-4222-8222-222222222222";

    const buildPolicy = (active: boolean): ReminderPolicy => ({
      id: policyId,
      kind: "deadline",
      offsetMinutes: -1440,
      timezone: "Europe/Moscow",
      audience: "lead-with-draft",
      active,
      validFrom: new Date("2026-01-01T00:00:00.000Z"),
      validUntil: null,
    });

    const seedActiveRule = async () => {
      // Seed the derived row directly so the policy writer does not create a
      // second version during setup; the test targets the false -> true
      // cascade itself.
      await repo.saveReminderPolicy(buildPolicy(false));
      await prisma.reminderRule.create({
        data: {
          id: ruleId,
          policyId,
          kind: "deadline",
          fireAt: new Date("2026-04-11T09:00:00.000Z"),
          deadline: expectDefined(testData.report.deadline),
          timezone: "Europe/Moscow",
          status: "active",
          version: 1,
          reportId: testData.report.id,
        },
      });
    };

    const ruleStatus = async () =>
      (await prisma.reminderRule.findUniqueOrThrow({ where: { id: ruleId } }))
        .status;

    it("saveReminderPolicy(active:false) parks derived rules as paused, and re-activating resumes them", async () => {
      // The fixture uses an April 2026 schedule; freeze the policy writer's
      // clock before that schedule so this test exercises activation rather
      // than the production rule that elapsed reminders stay paused.
      vi.useFakeTimers({
        toFake: ["Date"],
        now: new Date("2026-04-01T00:00:00.000Z"),
      });
      try {
        await seedActiveRule();
        expect(await ruleStatus()).toBe("active");

        await repo.saveReminderPolicy(buildPolicy(false));
        expect(await ruleStatus()).toBe("paused");

        await repo.saveReminderPolicy(buildPolicy(true));
        expect(await ruleStatus()).toBe("active");
      } finally {
        vi.useRealTimers();
      }
    });

    it("deleteReminderPolicy hard-deletes the policy, its rules, and their executions", async () => {
      await seedActiveRule();
      // Seed an execution on the rule so the documented cascade (executions
      // follow their rule on delete) is actually exercised.
      const executionId = "c3333333-3333-4333-8333-333333333333";
      await prisma.reminderExecution.create({
        data: {
          id: executionId,
          ruleId,
          recipientEmail: "lead@test.local",
          dedupeKey: `dk-${ruleId}`,
          status: "sent",
          sentAt: new Date("2026-04-11T09:01:00.000Z"),
          error: null,
          queuePayload: { kind: "deadline" },
        },
      });

      await repo.deleteReminderPolicy(policyId);

      expect(
        await prisma.reminderPolicy.findUnique({ where: { id: policyId } }),
      ).toBeNull();
      expect(
        await prisma.reminderRule.findUnique({ where: { id: ruleId } }),
      ).toBeNull();
      expect(
        await prisma.reminderExecution.findUnique({
          where: { id: executionId },
        }),
      ).toBeNull();
    });
  });
});
