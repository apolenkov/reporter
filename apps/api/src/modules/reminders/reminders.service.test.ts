import type { AdminReminderExecution } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../lib/logger";
import { unusedRemindersRepositoryStubs } from "./__tests__/reminders-scope.repository-stub.js";
import { ReminderExecutionIneligibleError } from "./reminders.errors.js";
import { ReminderDomainError, RemindersService } from "./reminders.service";
import {
  activeRule,
  createRepository,
  pausedRule,
  testPayload,
} from "./reminders.service.fixtures.js";
import type { RemindersRepository } from "./reminders.types";

describe("RemindersService", () => {
  it("creates a queued reminder execution for an active rule", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const execution = await service.requestReminderExecution(
      activeRule.id,
      "lead1@weeklyreport.local",
      testPayload,
    );

    expect(execution.status).toBe("queued");
    expect(execution.recipientEmail).toBe("lead1@weeklyreport.local");
  });

  it("returns the existing execution when the dedupe key matches", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const first = await service.requestReminderExecution(
      activeRule.id,
      "lead1@weeklyreport.local",
      testPayload,
    );
    const second = await service.requestReminderExecution(
      activeRule.id,
      "lead1@weeklyreport.local",
      testPayload,
    );

    expect(second.id).toBe(first.id);
  });

  it("rejects reminder execution for paused rules", async () => {
    const service = new RemindersService(
      createRepository(pausedRule),
      createNullLogger(),
    );

    await expect(
      service.requestReminderExecution(
        pausedRule.id,
        "lead1@weeklyreport.local",
        testPayload,
      ),
    ).rejects.toBeInstanceOf(ReminderDomainError);
  });

  it("marks queued reminders as sent", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const queued = await service.requestReminderExecution(
      activeRule.id,
      "lead1@weeklyreport.local",
      testPayload,
    );
    expect(await service.claimExecutionForSending(queued.id)).toMatchObject({
      executionId: queued.id,
      recipientEmail: queued.recipientEmail,
      kind: "deadline",
    });
    const sent = await service.markReminderSent(queued.id);

    expect(sent.status).toBe("sent");
    expect(sent.sentAt).toBeInstanceOf(Date);
  });
});

describe("reminder rule domain mapping and deduplication", () => {
  it("uses the deadline dispatch kind for a deadline rule", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const execution = await service.requestReminderExecution(
      activeRule.id,
      "lead1@weeklyreport.local",
      testPayload,
    );

    expect(execution.dedupeKey).toBe(
      `${activeRule.id}:deadline:2026-04-10:lead1@weeklyreport.local`,
    );
  });

  it("generates different dedupeKeys for different recipient emails", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const exec1 = await service.requestReminderExecution(
      activeRule.id,
      "lead1@weeklyreport.local",
      testPayload,
    );
    const exec2 = await service.requestReminderExecution(
      activeRule.id,
      "lead2@weeklyreport.local",
      testPayload,
    );

    expect(exec1.id).not.toBe(exec2.id);
    expect(exec1.dedupeKey).not.toBe(exec2.dedupeKey);
    expect(exec1.recipientEmail).toBe("lead1@weeklyreport.local");
    expect(exec2.recipientEmail).toBe("lead2@weeklyreport.local");
  });

  it("generates the same dedupeKey for the same email + rule + fireAt (deterministic)", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const exec1 = await service.requestReminderExecution(
      activeRule.id,
      "lead1@weeklyreport.local",
      testPayload,
    );
    const exec2 = await service.requestReminderExecution(
      activeRule.id,
      "lead1@weeklyreport.local",
      testPayload,
    );

    // Same inputs must produce the same execution (idempotency via dedupeKey)
    expect(exec2.id).toBe(exec1.id);
    expect(exec2.dedupeKey).toBe(exec1.dedupeKey);
  });

  it("dedupeKey contains recipientEmail as a component", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const execution = await service.requestReminderExecution(
      activeRule.id,
      "lead1@weeklyreport.local",
      testPayload,
    );

    expect(execution.dedupeKey).toContain("lead1@weeklyreport.local");
  });
});

describe("deadline payload — extended dedupe-key shape", () => {
  const deadlinePayload = {
    kind: "deadline" as const,
    cycleDate: "2026-04-19",
    leadName: "Lead Alpha",
    reportPeriod: "2026-04-13 → 2026-04-19",
    deadlineIso: "2026-04-19T15:00:00.000Z",
    sectionUrl: "http://localhost:3000/lead/report?reportId=abc",
    // Brand snapshot threaded through the payload.
    organization: {
      shortName: "Demo",
      fullName: "Example Software Department",
    },
  };

  it("builds dedupeKey of shape <ruleId>:deadline:<cycleDate>:<email> when payload is provided", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const exec = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      deadlinePayload,
    );

    expect(exec.dedupeKey).toBe(
      `${activeRule.id}:deadline:2026-04-19:lead@test.local`,
    );
  });

  it("two calls with same (ruleId, kind, cycleDate, email) collapse to one execution", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const first = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      deadlinePayload,
    );
    const second = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      deadlinePayload,
    );

    expect(second.id).toBe(first.id);
    expect(second.dedupeKey).toBe(first.dedupeKey);
  });

  it("different cycleDate ⇒ different dedupeKey ⇒ different execution", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const cycleN = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      { ...deadlinePayload, cycleDate: "2026-04-19" },
    );
    const cycleNplus1 = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      { ...deadlinePayload, cycleDate: "2026-04-26" },
    );

    expect(cycleNplus1.id).not.toBe(cycleN.id);
    expect(cycleNplus1.dedupeKey).not.toBe(cycleN.dedupeKey);
  });

  it("explicit payload uses its deadline cycle in the dedupe key", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const manual = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      testPayload,
    );

    // activeRule.fireAt is 2026-04-10T09:00:00.000Z — UTC-truncated to
    // 2026-04-10, the same shape a payload-bearing scheduler tick builds.
    expect(manual.dedupeKey).toBe(
      `${activeRule.id}:deadline:2026-04-10:lead@test.local`,
    );
  });

  it("manual and automated payloads collide for the same cycle", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const automated = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      { ...deadlinePayload, cycleDate: "2026-04-10" },
    );
    const manual = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      { ...testPayload, cycleDate: "2026-04-10" },
    );

    expect(manual.id).toBe(automated.id);
    expect(manual.dedupeKey).toBe(automated.dedupeKey);
  });

  it("payload dispatches for different cycles stay independent", async () => {
    const service = new RemindersService(
      createRepository(activeRule),
      createNullLogger(),
    );
    const manual = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      { ...testPayload, cycleDate: "2026-04-10" },
    );
    const automated = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      deadlinePayload,
    );

    expect(automated.id).not.toBe(manual.id);
    expect(automated.dedupeKey).not.toBe(manual.dedupeKey);
  });
});

// Enqueue is gated on the atomic record outcome: a concurrent duplicate tick
// must enqueue nothing.
describe("requestReminderExecution — enqueue gated on record outcome", () => {
  function buildRepo(created: boolean): RemindersRepository {
    const existing: AdminReminderExecution = {
      id: "99999999-9999-4999-8999-999999999999",
      ruleId: activeRule.id,
      reportId: activeRule.reportId,
      dedupeKey: `${activeRule.id}:${activeRule.fireAt.toISOString()}:lead@test.local`,
      status: "queued",
      scheduledFor: activeRule.fireAt,
      sentAt: null,
      recipientEmail: "lead@test.local",
      errorMessage: null,
    };
    const repository = {
      ...unusedRemindersRepositoryStubs(),
      getRule(ruleId: string) {
        return Promise.resolve(
          ruleId === activeRule.id ? structuredClone(activeRule) : null,
        );
      },
      getRulePeriodLabel: () => Promise.resolve("2026-04-07 → 2026-04-13"),
      findExecutionByDedupeKey() {
        return Promise.resolve(null);
      },
      insertExecutionOnConflict(candidate: AdminReminderExecution) {
        return Promise.resolve({
          execution: created ? candidate : structuredClone(existing),
          outcome: created ? ("created" as const) : ("deduplicated" as const),
        });
      },
      getExecutionQueuePayload: () =>
        Promise.resolve(structuredClone(testPayload)),
      getExecution() {
        return Promise.resolve(null);
      },
      listExecutions() {
        return Promise.resolve([]);
      },
    } satisfies RemindersRepository;
    return repository;
  }

  it("enqueues exactly one job when this caller creates the row", async () => {
    const repository = buildRepo(true);
    const addCalls: unknown[] = [];
    const queue = {
      enqueue: (...args: unknown[]) => {
        addCalls.push(args);
        return Promise.resolve();
      },
    };
    const service = new RemindersService(repository, createNullLogger(), queue);

    await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      testPayload,
    );

    expect(addCalls).toHaveLength(1);
  });

  it("enqueues nothing when the row already existed", async () => {
    const repository = buildRepo(false);
    const addCalls: unknown[] = [];
    const queue = {
      enqueue: (...args: unknown[]) => {
        addCalls.push(args);
        return Promise.resolve();
      },
    };
    const service = new RemindersService(repository, createNullLogger(), queue);

    await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      testPayload,
    );

    expect(addCalls).toHaveLength(0);
  });

  it("returns skipped and enqueues nothing when the atomic lifecycle guard loses", async () => {
    const repository = {
      ...buildRepo(true),
      insertExecutionOnConflict: () =>
        Promise.reject(new ReminderExecutionIneligibleError()),
    } satisfies RemindersRepository;
    const queue = { enqueue: vi.fn() };
    const service = new RemindersService(repository, createNullLogger(), queue);

    await expect(
      service.requestReminderExecutionWithOutcome(
        activeRule.id,
        "lead@test.local",
        testPayload,
      ),
    ).resolves.toEqual({ execution: null, outcome: "skipped" });
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it("parses a newly inserted execution before returning without a queue", async () => {
    const repository = {
      ...buildRepo(true),
      insertExecutionOnConflict: (candidate: AdminReminderExecution) =>
        Promise.resolve({
          execution: {
            ...candidate,
            status: "invalid-repository-status",
          } as unknown as AdminReminderExecution,
          outcome: "created" as const,
        }),
    } satisfies RemindersRepository;
    const service = new RemindersService(repository, createNullLogger());

    await expect(
      service.requestReminderExecution(
        activeRule.id,
        "lead@test.local",
        testPayload,
      ),
    ).rejects.toMatchObject({ name: "ZodError" });
  });
});
