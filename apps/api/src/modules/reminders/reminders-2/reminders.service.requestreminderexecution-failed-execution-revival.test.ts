import type { AdminReminderExecution } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger";
import type { RemindersRepository } from "../reminders-3/reminders.types";
import type { ReminderQueuePayload } from "../reminders-editable-report/reminders-queue-payload.js";
import { unusedRemindersRepositoryStubs } from "../tests/reminders-scope.repository-stub.js";
import { RemindersService } from "./reminders.service";
import { activeRule, testPayload } from "./reminders.service.fixtures.js";

// A failed row IS the manual re-dispatch's dedupe hit under the unified key, so
// the service revives it (atomic failed→queued) and enqueues a fresh job. Any
// other state, or a lost revival CAS, keeps the plain dedup return.
describe("requestReminderExecution — failed execution revival", () => {
  async function manualRedispatch(service: RemindersService): Promise<AdminReminderExecution> {
    const result = await service.requestReminderExecutionWithOutcome(
      activeRule.id,
      "lead@test.local",
      { payload: testPayload, dispatchSource: "manual" },
    );
    if (!result.execution) throw new Error("manual redispatch was skipped");
    return result.execution;
  }

  function buildFailedRepo(opts: {
    status: AdminReminderExecution["status"];
    requeueWins?: boolean;
    requeueCalls?: string[];
    requeuePayloads?: ReminderQueuePayload[];
  }): RemindersRepository {
    const existing: AdminReminderExecution = {
      id: "99999999-9999-4999-8999-999999999998",
      ruleId: activeRule.id,
      reportId: activeRule.reportId,
      dedupeKey: `${activeRule.id}:deadline:2026-04-10:lead@test.local`,
      status: opts.status,
      scheduledFor: activeRule.fireAt,
      sentAt: null,
      recipientEmail: "lead@test.local",
      errorMessage: opts.status === "failed" ? "SMTP down" : null,
    };
    return {
      ...unusedRemindersRepositoryStubs(),
      getRule(ruleId: string) {
        return Promise.resolve(ruleId === activeRule.id ? structuredClone(activeRule) : null);
      },
      getRulePeriodLabel: () => Promise.resolve("2026-04-07 → 2026-04-13"),
      findExecutionByDedupeKey() {
        return Promise.resolve(structuredClone(existing));
      },
      insertExecutionOnConflict(
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        _candidate: AdminReminderExecution,
        payload: ReminderQueuePayload,
        allowFailedRevival?: boolean,
      ) {
        if (allowFailedRevival && existing.status === "failed") {
          opts.requeueCalls?.push(existing.id);
          opts.requeuePayloads?.push(structuredClone(payload));
          if (opts.requeueWins ?? true) {
            return Promise.resolve({
              execution: {
                ...structuredClone(existing),
                status: "queued" as const,
                errorMessage: null,
              },
              outcome: "revived" as const,
            });
          }
        }
        return Promise.resolve({
          execution: structuredClone(existing),
          outcome: "deduplicated" as const,
        });
      },
      getExecutionQueuePayload: () => Promise.resolve(structuredClone(testPayload)),
      getExecution() {
        return Promise.resolve(null);
      },
      listExecutions() {
        return Promise.resolve([]);
      },
    } satisfies RemindersRepository;
  }

  function buildQueue(addCalls: unknown[]) {
    return {
      enqueue: (...args: unknown[]) => {
        addCalls.push(args);
        return Promise.resolve();
      },
    };
  }

  it("never revives a terminal failure on the next automatic tick", async () => {
    const requeueCalls: string[] = [];
    const addCalls: unknown[] = [];
    const service = new RemindersService(
      buildFailedRepo({ status: "failed", requeueCalls }),
      createNullLogger(),
      buildQueue(addCalls),
    );

    const result = await service.requestReminderExecutionWithOutcome(
      activeRule.id,
      "lead@test.local",
      { payload: testPayload },
    );

    expect(result.outcome).toBe("failed");
    expect(result.execution?.status).toBe("failed");
    expect(requeueCalls).toHaveLength(0);
    expect(addCalls).toHaveLength(0);
  });

  it("revives a failed row (failed→queued) and enqueues a fresh job", async () => {
    const requeueCalls: string[] = [];
    const addCalls: unknown[] = [];
    const service = new RemindersService(
      buildFailedRepo({ status: "failed", requeueCalls }),
      createNullLogger(),
      buildQueue(addCalls),
    );

    const result = await manualRedispatch(service);

    expect(requeueCalls).toHaveLength(1);
    expect(addCalls).toHaveLength(1);
    expect(result.status).toBe("queued");
    expect(result.errorMessage).toBeNull();
    // The revival must NOT reuse the row id as the queue jobId: the original
    // failed job is retained (removeOnFail count) and the backend silently
    // dedups an add against any still-existing jobId.
    const [jobId] = addCalls[0] as [string, ...unknown[]];
    expect(jobId).not.toBe("99999999-9999-4999-8999-999999999998");
    expect(jobId).toContain("99999999-9999-4999-8999-999999999998");
  });

  it("refreshes a failed row with the next current dispatch", async () => {
    const requeuePayloads: ReminderQueuePayload[] = [];
    const addCalls: unknown[] = [];
    const service = new RemindersService(
      buildFailedRepo({
        status: "failed",
        requeuePayloads,
      }),
      createNullLogger(),
      buildQueue(addCalls),
    );

    const result = await manualRedispatch(service);

    expect(result.status).toBe("queued");
    expect(requeuePayloads).toEqual([testPayload]);
    expect(addCalls).toHaveLength(1);
  });

  it("does not enqueue when another atomic caller wins revival", async () => {
    const addCalls: unknown[] = [];
    const service = new RemindersService(
      buildFailedRepo({ status: "failed", requeueWins: false }),
      createNullLogger(),
      buildQueue(addCalls),
    );

    const result = await manualRedispatch(service);

    expect(addCalls).toHaveLength(0);
    expect(result.status).toBe("failed");
  });

  it("never attempts revival for a row that is not failed", async () => {
    const requeueCalls: string[] = [];
    const addCalls: unknown[] = [];
    const service = new RemindersService(
      buildFailedRepo({ status: "sent", requeueCalls }),
      createNullLogger(),
      buildQueue(addCalls),
    );

    const result = await manualRedispatch(service);

    expect(requeueCalls).toHaveLength(0);
    expect(addCalls).toHaveLength(0);
    expect(result.status).toBe("sent");
  });

  it("fails loud when no queue is wired: a failed row is never flipped to queued-with-no-job", async () => {
    const requeueCalls: string[] = [];
    // No third argument → this.emailQueue is null, so there is no way to
    // enqueue a real job for a revived execution.
    const service = new RemindersService(
      buildFailedRepo({ status: "failed", requeueCalls }),
      createNullLogger(),
    );

    await expect(manualRedispatch(service)).rejects.toMatchObject({
      name: "ReminderDomainError",
      message: "Cannot revive a failed reminder execution: no email queue is wired.",
    });
    // The atomic revival must not run: no queue job could follow it.
    expect(requeueCalls).toHaveLength(0);
  });
});

// A synchronous enqueue throw must NOT leave a committed `queued` row with no
// job: the execution is marked `failed`, and the throw does not propagate past
// the recipient boundary so the scheduler tick continues.
describe("requestReminderExecution — enqueue failure is recorded, not swallowed", () => {
  function buildRepoCapturingFailures(failures: [string, string][]) {
    return {
      ...unusedRemindersRepositoryStubs(),
      getRule(ruleId: string) {
        return Promise.resolve(ruleId === activeRule.id ? structuredClone(activeRule) : null);
      },
      getRulePeriodLabel: () => Promise.resolve("2026-04-07 → 2026-04-13"),
      findExecutionByDedupeKey() {
        return Promise.resolve(null);
      },
      insertExecutionOnConflict(candidate: AdminReminderExecution) {
        return Promise.resolve({ execution: candidate, outcome: "created" });
      },
      markExecutionFailed(executionId: string, errorMessage: string) {
        failures.push([executionId, errorMessage]);
        return Promise.resolve();
      },
      getExecution() {
        return Promise.resolve(null);
      },
      listExecutions() {
        return Promise.resolve([]);
      },
    } satisfies RemindersRepository;
  }

  it("marks the execution failed (not queued) and does not rethrow", async () => {
    const failures: [string, string][] = [];
    const repository = buildRepoCapturingFailures(failures);
    const queue = {
      enqueue: () => {
        return Promise.reject(new Error("Redis unavailable"));
      },
    };
    const service = new RemindersService(repository, createNullLogger(), queue);

    const result = await service.requestReminderExecution(
      activeRule.id,
      "lead@test.local",
      testPayload,
    );

    expect(result.status).toBe("failed");
    expect(result.errorMessage).toBe("Redis unavailable");
    expect(failures).toEqual([[result.id, "Redis unavailable"]]);
  });

  it.each([
    ["empty", new Error("")],
    ["whitespace-only", new Error(" \t ")],
  ] as const)(
    "stores a deterministic non-empty failure for a %s enqueue error",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    async (_label, enqueueError) => {
      const failures: [string, string][] = [];
      const repository = buildRepoCapturingFailures(failures);
      const queue = {
        enqueue: () => Promise.reject(enqueueError),
      };
      const service = new RemindersService(repository, createNullLogger(), queue);

      const result = await service.requestReminderExecution(
        activeRule.id,
        "lead@test.local",
        testPayload,
      );

      expect(result).toMatchObject({
        status: "failed",
        errorMessage: "Unknown error",
      });
      expect(failures).toEqual([[result.id, "Unknown error"]]);
    },
  );
});

describe("stale sending reconciliation", () => {
  it("records every terminalized unknown delivery in telemetry", async () => {
    const recordUncertainDelivery = vi.fn();
    const repository = {
      ...unusedRemindersRepositoryStubs(),
      markStuckSendingUncertain: () => Promise.resolve(2),
    } satisfies RemindersRepository;
    const service = new RemindersService(repository, createNullLogger(), undefined, {
      captureJobContext: () => ({}),
      recordUncertainDelivery,
    });

    await expect(
      service.reconcileStuckSendingExecutions(new Date("2026-04-11T11:30:00.000Z")),
    ).resolves.toBe(2);
    expect(recordUncertainDelivery).toHaveBeenCalledWith(2);
  });
});
