import { Prisma } from "@prisma/client";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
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
  fakeOrganizationService,
  schedulerTestEnv,
} from "./__tests__/reminders-scheduler-harness.js";
import { RemindersPrismaRepository } from "./reminders.prisma-repository";
import { RemindersScheduler } from "./reminders.scheduler";
import { RemindersService } from "./reminders.service.js";
import { UNCERTAIN_DELIVERY_ERROR } from "./reminders-execution.prisma-query.js";
import type { ReminderQueuePayload } from "./reminders-queue-payload.js";
import { RemindersReaperScheduler } from "./reminders-reaper.scheduler";

const DEADLINE_POLICY_ID = "a0000000-0000-4000-a000-000000000703";
const ESCALATION_POLICY_ID = "a0000000-0000-4000-a000-000000000704";

describe("RemindersPrismaRepository (integration)", () => {
  const prisma = createTestPrisma();
  let repo: RemindersPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeAll(() => {
    repo = new RemindersPrismaRepository(prisma as unknown as PrismaService);
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);

    await prisma.reminderPolicy.createMany({
      data: [
        {
          id: DEADLINE_POLICY_ID,
          kind: "deadline",
          offsetMinutes: 540,
          timezone: "Europe/Moscow",
          audience: "LEAD_WITH_DRAFT",
          active: true,
          // The fixture deadline is historical; Prisma's default validFrom is
          // the insertion clock and would make every rule ineligible.
          validFrom: new Date("2026-01-01T00:00:00.000Z"),
        },
        {
          id: ESCALATION_POLICY_ID,
          kind: "escalation",
          offsetMinutes: 660,
          timezone: "UTC",
          audience: "HEAD_OF_LATE",
          active: true,
          validFrom: new Date("2026-01-01T00:00:00.000Z"),
        },
      ],
    });

    await prisma.reminderRule.create({
      data: {
        id: TEST_IDS.reminderRule,
        policyId: DEADLINE_POLICY_ID,
        kind: "deadline",
        fireAt: new Date("2026-04-11T09:00:00.000Z"),
        deadline: expectDefined(testData.report.deadline),
        timezone: "Europe/Moscow",
        status: "active",
        version: 1,
        reportId: testData.report.id,
      },
    });
  });

  const queuePayload: ReminderQueuePayload = {
    contractVersion: 1,
    kind: "deadline",
    cycleDate: "2026-04-11",
    leadName: "Test Lead",
    reportPeriod: "2026-04-06 → 2026-04-12",
    deadlineIso: "2026-04-11T00:00:00.000Z",
    sectionUrl: "https://example.test/lead/report",
    organization: {
      shortName: "WeeklyReport",
      fullName: "WeeklyReport Department",
    },
  };
  const queuePayloadJson = queuePayload as unknown as Prisma.InputJsonValue;

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  const ESC_RULE = "a0000000-0000-4000-a000-000000000620";
  const ESC_NOW = new Date("2026-04-11T13:00:00.000Z");

  async function createEscalationRule(id: string): Promise<void> {
    await prisma.reminderRule.create({
      data: {
        id,
        policyId: ESCALATION_POLICY_ID,
        kind: "escalation",
        fireAt: new Date("2026-04-11T11:00:00.000Z"),
        deadline: expectDefined(testData.report.deadline),
        timezone: "UTC",
        status: "active",
        version: 1,
        reportId: testData.report.id,
      },
    });
  }

  function baseExecution(id: string, dedupeKey: string) {
    return {
      id,
      ruleId: TEST_IDS.reminderRule,
      reportId: testData.report.id,
      dedupeKey,
      status: "queued" as const,
      scheduledFor: new Date("2026-04-11T09:00:00.000Z"),
      sentAt: null,
      recipientEmail: "lead@example.test",
      errorMessage: null,
    };
  }

  it("transitionExecutionToSending claims a queued row exactly once", async () => {
    await repo.insertExecutionOnConflict(
      baseExecution(TEST_IDS.reminderExec1, "cas-1"),
      queuePayload,
    );

    const first = await repo.transitionExecutionToSending(
      TEST_IDS.reminderExec1,
    );
    const second = await repo.transitionExecutionToSending(
      TEST_IDS.reminderExec1,
    );

    // Exactly one caller wins the queued → sending transition.
    expect(first).toEqual({
      recipientEmail: "lead@example.test",
      queuePayload,
    });
    expect(second).toBeNull();

    // The claim is durable and reads back as `sending`.
    const reread = await repo.getExecution(TEST_IDS.reminderExec1);
    expect(reread?.status).toBe("sending");
  });

  it("transitionExecutionToSending does not claim an already-sent row", async () => {
    await repo.insertExecutionOnConflict(
      baseExecution(TEST_IDS.reminderExec1, "cas-2"),
      queuePayload,
    );
    expect(
      await repo.transitionExecutionToSending(TEST_IDS.reminderExec1),
    ).not.toBeNull();
    expect(
      await repo.markExecutionSent(
        TEST_IDS.reminderExec1,
        new Date("2026-04-11T09:00:05.000Z"),
      ),
    ).not.toBeNull();

    const claimed = await repo.transitionExecutionToSending(
      TEST_IDS.reminderExec1,
    );

    expect(claimed).toBeNull();
    const reread = await repo.getExecution(TEST_IDS.reminderExec1);
    expect(reread?.status).toBe("sent");
  });

  it("releaseExecutionClaim flips a sending row back to the claimable status", async () => {
    await repo.insertExecutionOnConflict(
      baseExecution(TEST_IDS.reminderExec1, "release-1"),
      queuePayload,
    );
    const claimed = await repo.transitionExecutionToSending(
      TEST_IDS.reminderExec1,
    );
    expect(claimed).not.toBeNull();

    await repo.releaseExecutionClaim(TEST_IDS.reminderExec1);

    // Released back to the pre-claim status, so a retry's
    // transitionExecutionToSending can claim it again.
    const reclaimed = await repo.transitionExecutionToSending(
      TEST_IDS.reminderExec1,
    );
    expect(reclaimed).not.toBeNull();
  });

  it("releaseExecutionClaim is a no-op against an already-sent row", async () => {
    await repo.insertExecutionOnConflict(
      baseExecution(TEST_IDS.reminderExec1, "release-2"),
      queuePayload,
    );
    expect(
      await repo.transitionExecutionToSending(TEST_IDS.reminderExec1),
    ).not.toBeNull();
    expect(
      await repo.markExecutionSent(
        TEST_IDS.reminderExec1,
        new Date("2026-04-11T09:00:05.000Z"),
      ),
    ).not.toBeNull();

    await repo.releaseExecutionClaim(TEST_IDS.reminderExec1);

    const reread = await repo.getExecution(TEST_IDS.reminderExec1);
    expect(reread?.status).toBe("sent");
  });

  it("markExecutionFailed records a terminal failure but never clobbers a sent row", async () => {
    await repo.insertExecutionOnConflict(
      baseExecution(TEST_IDS.reminderExec1, "fail-1"),
      queuePayload,
    );
    await repo.markExecutionFailed(TEST_IDS.reminderExec1, "SMTP refused");

    const failed = await repo.getExecution(TEST_IDS.reminderExec1);
    expect(failed?.status).toBe("failed");
    expect(failed?.errorMessage).toBe("SMTP refused");

    // A late failure write must not overwrite a row that already reached sent.
    await repo.insertExecutionOnConflict(
      baseExecution(TEST_IDS.reminderExec2, "fail-2"),
      queuePayload,
    );
    expect(
      await repo.transitionExecutionToSending(TEST_IDS.reminderExec2),
    ).not.toBeNull();
    expect(
      await repo.markExecutionSent(
        TEST_IDS.reminderExec2,
        new Date("2026-04-11T09:00:05.000Z"),
      ),
    ).not.toBeNull();
    await repo.markExecutionFailed(TEST_IDS.reminderExec2, "too late");
    const stillSent = await repo.getExecution(TEST_IDS.reminderExec2);
    expect(stillSent?.status).toBe("sent");
  });

  it("terminalizes a stale sending row as unknown delivery, never fabricated sent", async () => {
    await repo.insertExecutionOnConflict(
      baseExecution(TEST_IDS.reminderExec1, "uncertain-1"),
      queuePayload,
    );
    expect(
      await repo.transitionExecutionToSending(TEST_IDS.reminderExec1),
    ).not.toBeNull();
    await prisma.reminderExecution.update({
      where: { id: TEST_IDS.reminderExec1 },
      data: { updatedAt: new Date("2026-04-11T09:00:00.000Z") },
    });

    await expect(
      repo.markStuckSendingUncertain(new Date("2026-04-11T09:30:00.000Z")),
    ).resolves.toBe(1);
    const uncertain = await repo.getExecution(TEST_IDS.reminderExec1);
    expect(uncertain?.status).toBe("failed");
    expect(uncertain?.errorMessage).toBe(UNCERTAIN_DELIVERY_ERROR);
  });

  it("revives a failed row with one atomic current payload write", async () => {
    await prisma.reminderExecution.create({
      data: {
        id: TEST_IDS.reminderExec1,
        ruleId: TEST_IDS.reminderRule,
        recipientEmail: "lead@test.local",
        dedupeKey: "retryable-failed",
        status: "failed",
        error: "temporary queue failure",
        queuePayload: queuePayloadJson,
      },
    });

    const result = await repo.insertExecutionOnConflict(
      baseExecution(TEST_IDS.reminderExec2, "retryable-failed"),
      queuePayload,
      true,
    );
    expect(result.outcome).toBe("revived");
    expect(result.execution.id).toBe(TEST_IDS.reminderExec1);

    const revived = await prisma.reminderExecution.findUniqueOrThrow({
      where: { id: TEST_IDS.reminderExec1 },
      select: { status: true, error: true, queuePayload: true },
    });
    expect(revived).toEqual({
      status: "pending",
      error: null,
      queuePayload: queuePayloadJson,
    });
  });

  it("rejects an execution without a renderer payload", async () => {
    await expect(
      prisma.$executeRaw(Prisma.sql`
        INSERT INTO "ReminderExecution"
          ("id", "ruleId", "recipientEmail", "dedupeKey", "status", "queuePayload", "updatedAt")
        VALUES
          (${TEST_IDS.reminderExec1}, ${TEST_IDS.reminderRule}, ${"lead@test.local"},
           ${"missing-renderer-payload"}, 'pending', NULL, CURRENT_TIMESTAMP)
      `),
    ).rejects.toThrow();
  });

  it("listStuckQueuedExecutions returns old queued rows and excludes sending / fresh rows", async () => {
    const cutoff = new Date("2026-04-11T12:00:00.000Z");
    const old = new Date("2026-04-11T09:00:00.000Z");
    // Created after the cutoff → within the window, not yet stranded.
    const fresh = new Date("2026-04-11T12:30:00.000Z");

    // Stranded queued row, old enough to reap.
    await prisma.reminderExecution.create({
      data: {
        id: TEST_IDS.reminderExec1,
        ruleId: TEST_IDS.reminderRule,
        recipientEmail: "lead@test.local",
        dedupeKey: "stuck-queued",
        status: "pending",
        createdAt: old,
        queuePayload: queuePayloadJson,
      },
    });
    // In-flight send: old, but intentionally NOT reclaimed.
    await prisma.reminderExecution.create({
      data: {
        id: TEST_IDS.reminderExec2,
        ruleId: TEST_IDS.reminderRule,
        recipientEmail: "lead@test.local",
        dedupeKey: "stuck-sending",
        status: "sending",
        createdAt: old,
        queuePayload: queuePayloadJson,
      },
    });
    // Freshly queued: within the window, not yet stranded.
    await prisma.reminderExecution.create({
      data: {
        id: "a0000000-0000-4000-a000-0000000000f5",
        ruleId: TEST_IDS.reminderRule,
        recipientEmail: "lead@test.local",
        dedupeKey: "fresh-queued",
        status: "pending",
        createdAt: fresh,
        queuePayload: queuePayloadJson,
      },
    });

    const stuck = await repo.listStuckQueuedExecutions(cutoff);

    expect(stuck).toHaveLength(1);
    expect(expectDefined(stuck[0]).id).toBe(TEST_IDS.reminderExec1);
  });

  it("leaves a reaper-recoverable queued row when the queue and its compensation both fail", async () => {
    const faultedEmail = "faulted-recipient@test.local";
    const nextEmail = "next-recipient@test.local";
    const [dueRule] = await repo.findDueDeadlineRules(
      new Date("2026-04-11T10:00:00.000Z"),
    );
    const scheduledRule = {
      ...expectDefined(dueRule),
      recipients: [
        {
          userId: testData.lead.id,
          email: faultedEmail,
          name: "Faulted Lead",
          notificationOptOut: false,
        },
        {
          userId: testData.head.id,
          email: nextEmail,
          name: "Next Lead",
          notificationOptOut: false,
        },
      ],
    };
    const enqueueError = new Error("Connection is closed.");
    const queue = {
      enqueue: vi
        .fn()
        .mockRejectedValueOnce(enqueueError)
        .mockResolvedValue(undefined),
    };
    const logger = { ...createNullLogger(), error: vi.fn() };
    const service = new RemindersService(repo, logger, queue);
    const request = vi.spyOn(service, "requestReminderExecutionWithOutcome");
    const scheduler = new RemindersScheduler(
      service,
      {
        findDueDeadlineRules: () => Promise.resolve([scheduledRule]),
        findDueEscalationRules: () => Promise.resolve([]),
      },
      fakeOrganizationService,
      schedulerTestEnv,
    );

    // PostgreSQL itself rejects the compensating failed write for one row.
    await prisma.$executeRawUnsafe(`
      CREATE OR REPLACE FUNCTION c1376_reject_failed_mark() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'c1376 compensation write rejected';
      END $$ LANGUAGE plpgsql
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER c1376_reject_failed_mark
      BEFORE UPDATE ON "ReminderExecution" FOR EACH ROW
      WHEN (NEW."status" = 'failed'
        AND NEW."recipientEmail" = 'faulted-recipient@test.local')
      EXECUTE FUNCTION c1376_reject_failed_mark()
    `);
    const tick = await scheduler
      .runOnce(new Date("2026-04-11T10:00:00.000Z"))
      .finally(async () => {
        await prisma.$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS c1376_reject_failed_mark ON "ReminderExecution"`,
        );
        await prisma.$executeRawUnsafe(
          `DROP FUNCTION IF EXISTS c1376_reject_failed_mark()`,
        );
      });

    // The enqueue cause is logged; the caller gets the database rejection of
    // the compensation, never a fabricated failed execution.
    expect(logger.error).toHaveBeenCalledWith(
      "failed to enqueue email reminder job",
      expect.objectContaining({ error: enqueueError.message }),
    );
    expect(request.mock.settledResults[0]?.type).toBe("rejected");
    const callerError: unknown = request.mock.settledResults[0]?.value;
    expect(callerError).toBeInstanceOf(Error);
    expect(callerError).not.toBe(enqueueError);
    expect(tick.requested).toBe(1);
    expect(tick.failed).toBe(1);
    expect(tick.failures.map((failure) => failure.recipientUserId)).toEqual([
      testData.lead.id,
    ]);

    const faulted = await prisma.reminderExecution.findFirstOrThrow({
      where: { recipientEmail: faultedEmail },
    });
    expect(faulted).toMatchObject({
      status: "pending",
      error: null,
      sentAt: null,
    });
    const next = await prisma.reminderExecution.findFirstOrThrow({
      where: { recipientEmail: nextEmail },
    });
    expect(next.status).toBe("pending");
    expect(queue.enqueue).toHaveBeenCalledTimes(2);
    expect(queue.enqueue.mock.calls[1]?.[0]).toBe(next.id);

    // The database has recovered; the reaper owns the stranded row. Deliver
    // the next row first so it is not another stale reaper candidate.
    await prisma.reminderExecution.update({
      where: { id: next.id },
      data: { status: "sent", sentAt: new Date() },
    });
    queue.enqueue.mockClear();
    const reaper = new RemindersReaperScheduler(service, repo);
    await reaper.runOnce(new Date(faulted.createdAt.getTime() + 16 * 60_000));

    expect(queue.enqueue).toHaveBeenCalledTimes(1);
    expect(queue.enqueue.mock.calls[0]?.[0]).toBe(faulted.id);
    expect(queue.enqueue.mock.calls[0]?.[3]).toEqual({
      replaceTerminal: true,
    });
    await expect(
      repo.transitionExecutionToSending(faulted.id),
    ).resolves.not.toBeNull();
    await expect(repo.transitionExecutionToSending(faulted.id)).resolves.toBe(
      null,
    );
  });

  it("escalation resolves the late lead's group head for an unpublished period", async () => {
    // Escalation ownership comes from the late lead's reporting group, even
    // when the report has no publisher yet.
    expect(testData.report.publishedById).toBeNull();
    await prisma.reportingGroup.update({
      where: { id: TEST_IDS.group },
      data: { headUserId: testData.head.id },
    });
    await createEscalationRule(ESC_RULE);

    const due = await repo.findDueEscalationRules(ESC_NOW);
    const rule = due.find((r) => r.id === ESC_RULE);

    expect(rule).toBeDefined();
    expect(rule?.groups).toHaveLength(1);
    expect(rule?.groups[0]?.head.email).toBe(testData.head.email);
    expect(rule?.groups[0]?.lateLeads).toHaveLength(1);
    expect(rule?.groups[0]?.lateLeads[0]?.sectionTitle).toBe("Test Group");
  });
});
