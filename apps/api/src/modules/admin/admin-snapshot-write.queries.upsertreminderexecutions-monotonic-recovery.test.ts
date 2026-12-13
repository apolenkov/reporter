import { describe, expect, it, vi } from "vitest";

import { AdminSnapshotConflictError } from "./admin-errors.js";
import { upsertReminderExecutions } from "./admin-snapshot/reminder-execution-restore.js";
import {
  applyPoliciesToNewPeriods,
  reconcileRestoredReminderRuleStatuses,
  upsertReminderPolicies,
  upsertReminderRules,
} from "./admin-snapshot/reminders.js";
import {
  executionCreatedAt,
  executionUpdatedAt,
  liveExecution,
  queuePayload,
  recoveryExecution,
  REPORT_ID,
  USER_ID,
} from "./admin-snapshot-write.queries.fixtures.js";

function executionRestoreTx(existingRows: readonly object[]) {
  return {
    $queryRaw: vi.fn().mockResolvedValue([]),
    reminderExecution: {
      findMany: vi.fn().mockResolvedValue(existingRows),
      create: vi.fn().mockResolvedValue(undefined),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
}

describe("upsertReminderExecutions — monotonic recovery", () => {
  it("creates a missing queued execution with exact durable data", async () => {
    const tx = executionRestoreTx([]);

    await upsertReminderExecutions(tx as never, [recoveryExecution]);

    expect(tx.reminderExecution.create).toHaveBeenCalledWith({
      data: {
        id: recoveryExecution.id,
        ruleId: recoveryExecution.ruleId,
        recipientEmail: recoveryExecution.recipientEmail,
        dedupeKey: recoveryExecution.dedupeKey,
        status: "pending",
        sentAt: null,
        error: null,
        queuePayload,
        createdAt: executionCreatedAt,
        updatedAt: executionUpdatedAt,
      },
    });
  });

  it.each(["sending", "sent", "failed"] as const)(
    "does not regress a live %s execution to a stale queued snapshot",
    async (status) => {
      const tx = executionRestoreTx([liveExecution(status)]);

      await upsertReminderExecutions(tx as never, [recoveryExecution]);

      expect(tx.reminderExecution.updateMany).not.toHaveBeenCalled();
      expect(tx.reminderExecution.create).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["sent", { sentAt: new Date("2026-04-10T09:02:00.000Z") }],
    ["failed", { errorMessage: "different terminal SMTP failure" }],
  ] as const)(
    "rejects newer conflicting %s outcome data",
    async (status, outcome) => {
      const existing = liveExecution(status);
      const snapshot = {
        ...recoveryExecution,
        status,
        sentAt: status === "sent" ? new Date("2026-04-10T09:01:00.000Z") : null,
        errorMessage: status === "failed" ? existing.error : null,
        updatedAt: new Date("2026-04-10T10:01:00.000Z"),
        ...outcome,
      };

      await expect(
        upsertReminderExecutions(executionRestoreTx([existing]) as never, [
          snapshot,
        ]),
      ).rejects.toBeInstanceOf(AdminSnapshotConflictError);
    },
  );

  it("advances queued to sent through a compare-and-set", async () => {
    const existing = {
      ...liveExecution("pending"),
      updatedAt: new Date("2026-04-10T08:45:00.000Z"),
    };
    const sentSnapshot = {
      ...recoveryExecution,
      status: "sent" as const,
      sentAt: new Date("2026-04-10T09:01:00.000Z"),
      updatedAt: new Date("2026-04-10T09:01:00.000Z"),
    };
    const tx = executionRestoreTx([existing]);

    await upsertReminderExecutions(tx as never, [sentSnapshot]);

    expect(tx.reminderExecution.updateMany).toHaveBeenCalledWith({
      where: {
        id: recoveryExecution.id,
        status: "pending",
        updatedAt: existing.updatedAt,
      },
      data: {
        status: "sent",
        sentAt: sentSnapshot.sentAt,
        error: null,
        updatedAt: sentSnapshot.updatedAt,
      },
    });
  });

  it.each([
    ["sent", "pending"],
    ["sending", "pending"],
    ["failed", "sending"],
  ] as const)(
    "does not apply a stale %s snapshot over a newer live %s state",
    async (snapshotStatus, liveStatus) => {
      const tx = executionRestoreTx([liveExecution(liveStatus)]);
      const staleSnapshot = {
        ...recoveryExecution,
        status: snapshotStatus,
        sentAt:
          snapshotStatus === "sent"
            ? new Date("2026-04-10T09:01:00.000Z")
            : null,
        errorMessage:
          snapshotStatus === "failed" ? "old terminal failure" : null,
        updatedAt: new Date("2026-04-10T09:00:00.000Z"),
      };

      await upsertReminderExecutions(tx as never, [staleSnapshot]);

      expect(tx.reminderExecution.updateMany).not.toHaveBeenCalled();
    },
  );

  it("rejects different lifecycle data at the same timestamp", async () => {
    const existing = {
      ...liveExecution("sending"),
      updatedAt: recoveryExecution.updatedAt,
    };
    const tx = executionRestoreTx([existing]);

    await expect(
      upsertReminderExecutions(tx as never, [recoveryExecution]),
    ).rejects.toBeInstanceOf(AdminSnapshotConflictError);
  });

  it.each(["sending", "sent", "failed"] as const)(
    "rejects a newer queued snapshot over a live %s execution",
    async (status) => {
      const existing = liveExecution(status);
      const tx = executionRestoreTx([existing]);
      const newerQueuedSnapshot = {
        ...recoveryExecution,
        updatedAt: new Date("2026-04-10T10:01:00.000Z"),
      };

      await expect(
        upsertReminderExecutions(tx as never, [newerQueuedSnapshot]),
      ).rejects.toBeInstanceOf(AdminSnapshotConflictError);
      expect(tx.reminderExecution.updateMany).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["rule", { ruleId: USER_ID }],
    ["recipient", { recipientEmail: "other@example.test" }],
    ["payload", { queuePayload: { ...queuePayload, leadName: "Other" } }],
  ] as const)("rejects a live %s identity conflict", async (_label, change) => {
    const tx = executionRestoreTx([{ ...liveExecution("pending"), ...change }]);

    await expect(
      upsertReminderExecutions(tx as never, [recoveryExecution]),
    ).rejects.toBeInstanceOf(AdminSnapshotConflictError);
  });

  it("rejects a dedupe key already owned by another execution id", async () => {
    const tx = executionRestoreTx([
      {
        ...liveExecution("sent"),
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab",
      },
    ]);

    await expect(
      upsertReminderExecutions(tx as never, [recoveryExecution]),
    ).rejects.toBeInstanceOf(AdminSnapshotConflictError);
  });
});

describe("upsertReminderRules — retained execution compatibility", () => {
  it("rejects an identity-changing rule update with retained executions", async () => {
    const rule = {
      id: recoveryExecution.ruleId,
      reportId: recoveryExecution.reportId,
      policyId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      kind: "deadline" as const,
      fireAt: recoveryExecution.scheduledFor,
      deadline: recoveryExecution.scheduledFor,
      timezone: "Europe/Moscow",
      status: "active" as const,
      version: 1,
    };
    const tx = {
      reminderRule: { create: vi.fn(), update: vi.fn() },
    };

    await expect(
      upsertReminderRules(
        tx as never,
        [{ ...rule, fireAt: new Date(0) }],
        [{ ...rule, _count: { executions: 1 } }],
      ),
    ).rejects.toBeInstanceOf(AdminSnapshotConflictError);
    expect(tx.reminderRule.update).not.toHaveBeenCalled();
  });
});

describe("upsertReminderPolicies — retained rule consistency", () => {
  it("pauses every retained live rule even when the rule is omitted from the snapshot", async () => {
    const tx = {
      reminderPolicy: { upsert: vi.fn().mockResolvedValue(undefined) },
      reminderRule: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    const policy = {
      id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      kind: "deadline" as const,
      offsetMinutes: -1440,
      timezone: "Europe/Moscow",
      audience: "lead-with-draft" as const,
      active: false,
      validFrom: new Date("2026-01-01T00:00:00.000Z"),
      validUntil: null,
    };

    await upsertReminderPolicies(tx as never, [policy]);

    expect(tx.reminderRule.updateMany).toHaveBeenCalledWith({
      where: { policyId: policy.id },
      data: { status: "paused" },
    });
  });

  it("does not reactivate historical rules when an active policy is restored", async () => {
    const tx = {
      reminderPolicy: { upsert: vi.fn().mockResolvedValue(undefined) },
      reminderRule: { updateMany: vi.fn() },
    };
    const policy = {
      id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      kind: "deadline" as const,
      offsetMinutes: 0,
      timezone: "Europe/Moscow",
      audience: "lead-with-draft" as const,
      active: true,
      validFrom: new Date("2026-01-01T00:00:00.000Z"),
      validUntil: null,
    };

    await upsertReminderPolicies(tx as never, [policy]);

    expect(tx.reminderRule.updateMany).not.toHaveBeenCalled();
  });
});

describe("reconcileRestoredReminderRuleStatuses — additive restore", () => {
  const policy = {
    id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    kind: "deadline" as const,
    offsetMinutes: 0,
    timezone: "Europe/Moscow",
    audience: "lead-with-draft" as const,
    active: true,
    validFrom: new Date("2026-01-01T00:00:00.000Z"),
    validUntil: null,
  };
  const currentDeadline = new Date("2026-04-11T09:00:00.000Z");
  const report = {
    deadline: currentDeadline,
    status: "draft",
    periodState: "open",
    periodStatus: "open",
    archived: false,
  };

  it("pauses an active superseded version without changing the latest rule", async () => {
    const historicalRuleId = "10000000-0000-4000-8000-000000000001";
    const rules = [
      {
        id: historicalRuleId,
        reportId: recoveryExecution.reportId,
        policyId: policy.id,
        kind: policy.kind,
        fireAt: new Date("2026-04-10T09:00:00.000Z"),
        deadline: new Date("2026-04-10T09:00:00.000Z"),
        timezone: policy.timezone,
        status: "active",
        version: 1,
        report,
      },
      {
        id: "20000000-0000-4000-8000-000000000002",
        reportId: recoveryExecution.reportId,
        policyId: policy.id,
        kind: policy.kind,
        fireAt: currentDeadline,
        deadline: currentDeadline,
        timezone: policy.timezone,
        status: "active",
        version: 2,
        report,
      },
    ];
    const tx = {
      reminderRule: {
        findMany: vi.fn().mockResolvedValue(rules),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };

    await reconcileRestoredReminderRuleStatuses(tx as never, [policy]);

    expect(tx.reminderRule.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [historicalRuleId] }, status: "active" },
      data: { status: "paused" },
    });
  });

  it("pauses an omitted retained latest rule whose identity is stale", async () => {
    const staleRule = {
      id: recoveryExecution.ruleId,
      reportId: recoveryExecution.reportId,
      policyId: policy.id,
      kind: policy.kind,
      fireAt: new Date("2026-04-10T09:00:00.000Z"),
      deadline: new Date("2026-04-10T09:00:00.000Z"),
      timezone: policy.timezone,
      status: "active",
      version: 1,
      report,
    };
    const tx = {
      reminderRule: {
        findMany: vi.fn().mockResolvedValue([staleRule]),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };

    await reconcileRestoredReminderRuleStatuses(tx as never, [policy]);

    expect(tx.reminderRule.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [staleRule.id] }, status: "active" },
      data: { status: "paused" },
    });
  });

  it("pauses a stale target-only rule retained on a restored report", async () => {
    const targetOnlyPolicyId = "10000000-0000-4000-8000-000000000016";
    const staleRule = {
      id: "10000000-0000-4000-8000-000000000017",
      reportId: recoveryExecution.reportId,
      policyId: targetOnlyPolicyId,
      kind: policy.kind,
      fireAt: new Date("2026-04-10T09:00:00.000Z"),
      deadline: new Date("2026-04-10T09:00:00.000Z"),
      timezone: policy.timezone,
      status: "active",
      version: 1,
      report: { ...report, deadline: currentDeadline },
      policy: {
        kind: policy.kind,
        offsetMinutes: policy.offsetMinutes,
        timezone: policy.timezone,
        active: true,
        validFrom: policy.validFrom,
        validUntil: policy.validUntil,
      },
    };
    const tx = {
      reminderRule: {
        findMany: vi.fn().mockResolvedValue([staleRule]),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };

    await reconcileRestoredReminderRuleStatuses(tx as never, [], [REPORT_ID]);

    expect(tx.reminderRule.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [staleRule.id] }, status: "active" },
      data: { status: "paused" },
    });
  });
});

describe("applyPoliciesToNewPeriods — restored policy exclusions", () => {
  it("deduplicates policies in first-seen order and isolates each report", async () => {
    const otherReportId = "10000000-0000-4000-8000-000000000018";
    const firstPolicyId = "10000000-0000-4000-8000-000000000019";
    const secondPolicyId = "10000000-0000-4000-8000-000000000020";
    const otherPolicyId = "10000000-0000-4000-8000-000000000021";
    const reminderRules = [
      { reportId: REPORT_ID, policyId: secondPolicyId },
      { reportId: otherReportId, policyId: otherPolicyId },
      { reportId: REPORT_ID, policyId: firstPolicyId },
      { reportId: REPORT_ID, policyId: secondPolicyId },
    ];
    const calls: (readonly [string, Date, ReadonlySet<string> | undefined])[] =
      [];
    const applyToPeriod = vi.fn(
      (
        reportId: string,
        now: Date,
        excludedPolicyIds: ReadonlySet<string> | undefined,
      ) => {
        calls.push([reportId, now, excludedPolicyIds]);
      },
    );

    await applyPoliciesToNewPeriods(
      { applyToPeriod } as never,
      reminderRules as never,
      [
        { id: REPORT_ID, deadline: new Date("2026-04-11T09:00:00.000Z") },
        {
          id: otherReportId,
          deadline: new Date("2026-04-18T09:00:00.000Z"),
        },
      ],
    );

    expect(applyToPeriod).toHaveBeenCalledTimes(2);
    expect(applyToPeriod).toHaveBeenNthCalledWith(
      1,
      REPORT_ID,
      expect.any(Date),
      new Set([secondPolicyId, firstPolicyId]),
    );
    expect(applyToPeriod).toHaveBeenNthCalledWith(
      2,
      otherReportId,
      expect.any(Date),
      new Set([otherPolicyId]),
    );
    expect(Array.from(calls[0]?.[2] ?? [])).toEqual([
      secondPolicyId,
      firstPolicyId,
    ]);
    expect(Array.from(calls[1]?.[2] ?? [])).toEqual([otherPolicyId]);
  });

  it("continues past a failing period and returns the failure list", async () => {
    // Post-commit applicator failures must not short-circuit the remaining
    // periods nor reject the already-committed restore.
    const otherReportId = "10000000-0000-4000-8000-000000000018";
    const applyToPeriod = vi.fn((reportId: string) =>
      reportId === REPORT_ID
        ? Promise.reject(new Error("applicator down"))
        : Promise.resolve({ created: 0, updated: 0, skipped: 0 }),
    );

    const failures = await applyPoliciesToNewPeriods(
      { applyToPeriod } as never,
      [] as never,
      [
        { id: REPORT_ID, deadline: new Date("2026-04-11T09:00:00.000Z") },
        { id: otherReportId, deadline: new Date("2026-04-18T09:00:00.000Z") },
      ],
    );

    expect(applyToPeriod).toHaveBeenCalledTimes(2);
    expect(failures).toEqual([
      { periodId: REPORT_ID, error: "applicator down" },
    ]);
  });

  it("returns an empty failure list when no applicator is wired", async () => {
    await expect(
      applyPoliciesToNewPeriods(undefined, [] as never, [
        { id: REPORT_ID, deadline: new Date("2026-04-11T09:00:00.000Z") },
      ]),
    ).resolves.toEqual([]);
  });
});
