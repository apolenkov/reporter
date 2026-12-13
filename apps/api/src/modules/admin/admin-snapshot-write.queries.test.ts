import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { AdminSnapshotConflictError } from "./admin-errors.js";
import { lockRestoredReports } from "./admin-snapshot/period-locks.js";
import { lockReminderRestoreGraph } from "./admin-snapshot/reminder-locks.js";
import {
  ACTIVITY_ID,
  AUTHOR_ID,
  GROUP_ID,
  REPORT_ID,
  SECTION_ID,
  sqlText,
  STABLE_ID,
  USER_ID,
} from "./admin-snapshot-write.queries.fixtures.js";
import { saveSnapshot } from "./admin-snapshot-write.queries.js";

describe("saveSnapshot — reporting-group integrity", () => {
  it("rejects a groupless lead before opening a restore transaction", async () => {
    const transaction = vi.fn();
    const prisma = { $transaction: transaction } as unknown as PrismaService;
    const malformedSnapshot = {
      users: [
        {
          id: USER_ID,
          email: "lead@example.test",
          name: "Lead Example",
          lastName: "Lead",
          firstName: "Example",
          middleName: null,
          position: null,
          role: "lead",
          isActive: true,
        },
      ],
      groups: [],
      projects: [],
      periods: [],
      reminderRules: [],
      reminderExecutions: [],
      policies: [],
    };

    await expect(
      saveSnapshot(prisma, undefined, malformedSnapshot as never),
    ).rejects.toThrow(/reportingGroupId/);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("rejects a published record with mismatched snapshot identity before opening a restore transaction", async () => {
    const transaction = vi.fn();
    const prisma = { $transaction: transaction } as unknown as PrismaService;
    const publishedAt = new Date("2026-04-19T15:00:00.000Z");
    const periodStart = new Date("2026-04-13T00:00:00.000Z");
    const periodEnd = new Date("2026-04-19T23:59:59.000Z");
    const malformedSnapshot = {
      users: [],
      groups: [],
      projects: [],
      periods: [
        {
          id: REPORT_ID,
          periodStart,
          periodEnd,
          deadline: null,
          status: "published",
          periodState: "published",
          periodStatus: "published",
          archived: false,
          weekLabel: null,
          autoPublished: false,
          autoArchived: false,
          publishedAt,
          publishedById: null,
          reopenedAt: null,
          publishedSnapshot: {
            reportId: USER_ID,
            periodStart,
            periodEnd,
            deadline: null,
            status: "published",
            publishedAt,
            publishedById: null,
            publishedByName: null,
            portfolioOverview: {
              status: "green",
              totals: { green: 0, yellow: 0, red: 0 },
            },
            sections: [
              {
                reportSectionId: SECTION_ID,
                reportId: REPORT_ID,
                authorId: AUTHOR_ID,
                authorName: "Recovered Lead",
                authorRole: "lead",
                version: 1,
                status: "submitted",
                submittedAt: publishedAt,
                late: false,
                projects: [],
                referencedProjects: [],
                items: [
                  {
                    id: ACTIVITY_ID,
                    stableId: STABLE_ID,
                    projectId: null,
                    activityId: ACTIVITY_ID,
                    type: "current",
                    text: "Published item",
                    tag: "general",
                    workflowStatus: "in_progress",
                    carriedOver: false,
                    stageNames: [],
                  },
                ],
                risks: [],
                decisions: [],
                activities: [],
                reviews: [],
                groupId: GROUP_ID,
                groupName: "Recovered Group",
              },
            ],
          },
        },
      ],
      reminderRules: [],
      reminderExecutions: [],
      policies: [],
    };

    let error: unknown;
    try {
      await saveSnapshot(prisma, undefined, malformedSnapshot as never);
    } catch (error_) {
      error = error_;
    }
    expect(error).toBeInstanceOf(ZodError);
    if (!(error instanceof ZodError)) {
      throw new Error("Expected snapshot validation to throw ZodError");
    }
    expect(error.issues).toEqual([
      expect.objectContaining({
        path: ["periods", 0, "publishedSnapshot", "reportId"],
        message: "Published snapshot must belong to the restored report.",
      }),
    ]);
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe("saveSnapshot — period order", () => {
  it("rejects an inverted period before opening a restore transaction", async () => {
    const transaction = vi.fn();
    const prisma = { $transaction: transaction } as unknown as PrismaService;
    const invertedSnapshot = {
      users: [],
      groups: [],
      projects: [],
      periods: [
        {
          id: REPORT_ID,
          periodStart: new Date("2026-04-19T00:00:00.000Z"),
          periodEnd: new Date("2026-04-13T23:59:59.000Z"),
          deadline: null,
          status: "draft",
          periodState: "open",
          periodStatus: "open",
          archived: false,
          weekLabel: null,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
          publishedSnapshot: null,
        },
      ],
      reminderRules: [],
      reminderExecutions: [],
      policies: [],
    };

    await expect(
      saveSnapshot(prisma, undefined, invertedSnapshot as never),
    ).rejects.toMatchObject({
      issues: [
        expect.objectContaining({
          path: ["periods", 0, "periodEnd"],
          message: "Period end must not be before period start.",
        }),
      ],
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it("rejects an inverted published row and snapshot envelope before opening a transaction", async () => {
    const transaction = vi.fn();
    const prisma = { $transaction: transaction } as unknown as PrismaService;
    const periodStart = new Date("2026-08-30T00:00:00.000Z");
    const periodEnd = new Date("2026-08-24T00:00:00.000Z");
    const publishedAt = new Date("2026-08-30T10:00:00.000Z");
    const invertedSnapshot = {
      users: [],
      groups: [],
      projects: [],
      periods: [
        {
          id: REPORT_ID,
          periodStart,
          periodEnd,
          deadline: null,
          status: "published",
          periodState: "published",
          periodStatus: "published",
          archived: false,
          weekLabel: null,
          autoPublished: false,
          autoArchived: false,
          publishedAt,
          publishedById: null,
          reopenedAt: null,
          publishedSnapshot: {
            reportId: REPORT_ID,
            periodStart,
            periodEnd,
            deadline: null,
            status: "published",
            publishedAt,
            publishedById: null,
            publishedByName: null,
            portfolioOverview: {
              status: "green",
              totals: { green: 0, yellow: 0, red: 0 },
            },
            sections: [],
          },
        },
      ],
      reminderRules: [],
      reminderExecutions: [],
      policies: [],
    };

    let error: unknown;
    try {
      await saveSnapshot(prisma, undefined, invertedSnapshot as never);
    } catch (error_) {
      error = error_;
    }
    expect(error).toBeInstanceOf(ZodError);
    if (!(error instanceof ZodError)) {
      throw new Error("Expected snapshot validation to throw ZodError");
    }
    expect(error.issues.length).toBeGreaterThan(0);
    expect(
      error.issues.every(
        (issue) =>
          issue.message === "Period end must not be before period start.",
      ),
    ).toBe(true);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("rejects a reopened row whose retained publication envelope is inverted", async () => {
    const transaction = vi.fn();
    const prisma = { $transaction: transaction } as unknown as PrismaService;
    const periodStart = new Date("2026-08-24T00:00:00.000Z");
    const periodEnd = new Date("2026-08-30T00:00:00.000Z");
    const publishedAt = new Date("2026-08-30T10:00:00.000Z");
    const reopenedAt = new Date("2026-08-31T09:00:00.000Z");
    const invertedEnvelope = {
      reportId: REPORT_ID,
      periodStart: periodEnd,
      periodEnd: periodStart,
      deadline: null,
      status: "published",
      publishedAt,
      publishedById: null,
      publishedByName: null,
      portfolioOverview: {
        status: "green",
        totals: { green: 0, yellow: 0, red: 0 },
      },
      sections: [],
    };
    const reopenedSnapshot = {
      users: [],
      groups: [],
      projects: [],
      periods: [
        {
          id: REPORT_ID,
          periodStart,
          periodEnd,
          deadline: null,
          status: "published",
          periodState: "open",
          periodStatus: "reopened",
          archived: false,
          weekLabel: null,
          autoPublished: false,
          autoArchived: false,
          publishedAt,
          publishedById: null,
          reopenedAt,
          publishedSnapshot: invertedEnvelope,
        },
      ],
      reminderRules: [],
      reminderExecutions: [],
      policies: [],
    };

    let error: unknown;
    try {
      await saveSnapshot(prisma, undefined, reopenedSnapshot as never);
    } catch (error_) {
      error = error_;
    }
    expect(error).toBeInstanceOf(ZodError);
    if (!(error instanceof ZodError)) {
      throw new Error("Expected snapshot validation to throw ZodError");
    }
    expect(error.issues.length).toBeGreaterThan(0);
    expect(
      error.issues.every(
        (issue) =>
          issue.message === "Period end must not be before period start.",
      ),
    ).toBe(true);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("lets a one-day period reach the restore transaction", async () => {
    const day = new Date("2026-08-24T00:00:00.000Z");
    const failure = new Error("restore transaction reached");
    const transaction = vi.fn().mockRejectedValue(failure);
    const prisma = { $transaction: transaction } as unknown as PrismaService;
    const oneDaySnapshot = {
      users: [],
      groups: [],
      projects: [],
      periods: [
        {
          id: REPORT_ID,
          periodStart: day,
          periodEnd: day,
          deadline: null,
          status: "draft",
          periodState: "open",
          periodStatus: "open",
          archived: false,
          weekLabel: null,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
          publishedSnapshot: null,
        },
      ],
      reminderRules: [],
      reminderExecutions: [],
      policies: [],
    };

    await expect(
      saveSnapshot(prisma, undefined, oneDaySnapshot as never),
    ).rejects.toBe(failure);
    expect(transaction).toHaveBeenCalledOnce();
  });
});

describe("saveSnapshot — deterministic pre-transaction validation", () => {
  it("rejects duplicate business identity before opening a restore transaction", async () => {
    const transaction = vi.fn();
    const prisma = { $transaction: transaction } as unknown as PrismaService;
    const viewer = {
      id: USER_ID,
      email: "viewer@example.test",
      name: "Viewer Example",
      lastName: "Viewer",
      firstName: "Example",
      middleName: null,
      position: null,
      role: "viewer",
      isActive: true,
    };
    const duplicateEmailSnapshot = {
      users: [
        viewer,
        {
          ...viewer,
          id: "10000000-0000-4000-8000-000000000010",
          email: viewer.email.toUpperCase(),
        },
      ],
      groups: [],
      projects: [],
      periods: [],
      reminderRules: [],
      reminderExecutions: [],
      policies: [],
    };

    await expect(
      saveSnapshot(prisma, undefined, duplicateEmailSnapshot as never),
    ).rejects.toThrow(/User email duplicates users\[0\]/);
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe("saveSnapshot — concurrent identity collisions", () => {
  const emptySnapshot = {
    users: [],
    groups: [],
    projects: [],
    periods: [],
    reminderRules: [],
    reminderExecutions: [],
    policies: [],
  };

  it("reports a unique collision inside the restore transaction as a conflict", async () => {
    const collision = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint failed on the fields: (`id`)",
      { code: "P2002", clientVersion: "test" },
    );
    const transaction = vi.fn().mockRejectedValue(collision);
    const prisma = { $transaction: transaction } as unknown as PrismaService;

    await expect(
      saveSnapshot(prisma, undefined, emptySnapshot as never),
    ).rejects.toBeInstanceOf(AdminSnapshotConflictError);
  });

  it("propagates any other restore failure unchanged", async () => {
    const failure = new Error("restore failed");
    const transaction = vi.fn().mockRejectedValue(failure);
    const prisma = { $transaction: transaction } as unknown as PrismaService;

    await expect(
      saveSnapshot(prisma, undefined, emptySnapshot as never),
    ).rejects.toBe(failure);
  });
});

describe("lockReminderRestoreGraph — canonical policy ownership locks", () => {
  it("fails closed when a rule moves to an unlocked policy during lock acquisition", async () => {
    const ruleId = "10000000-0000-4000-8000-000000000011";
    const oldPolicyId = "10000000-0000-4000-8000-000000000012";
    const targetPolicyId = "10000000-0000-4000-8000-000000000013";
    const racedPolicyId = "10000000-0000-4000-8000-000000000014";
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      reminderRule: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ policyId: oldPolicyId }])
          .mockResolvedValueOnce([
            {
              id: ruleId,
              reportId: REPORT_ID,
              policyId: racedPolicyId,
              kind: "deadline",
              fireAt: new Date("2026-04-10T09:00:00.000Z"),
              deadline: new Date("2026-04-11T09:00:00.000Z"),
              timezone: "Europe/Moscow",
              version: 1,
              _count: { executions: 0 },
            },
          ]),
      },
    };

    await expect(
      lockReminderRestoreGraph(tx as never, [ruleId], [targetPolicyId]),
    ).rejects.toBeInstanceOf(AdminSnapshotConflictError);
  });

  it("discovers and locks policies for retained rules on restored reports", async () => {
    const targetPolicyId = "10000000-0000-4000-8000-000000000015";
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      reminderRule: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ policyId: targetPolicyId }])
          .mockResolvedValueOnce([]),
      },
    };

    await lockReminderRestoreGraph(tx as never, [], [], [REPORT_ID]);

    expect(tx.reminderRule.findMany).toHaveBeenNthCalledWith(1, {
      where: { OR: [{ reportId: { in: [REPORT_ID] } }] },
      select: { policyId: true },
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    const queryCalls: readonly unknown[][] = vi.mocked(tx.$queryRaw).mock.calls;
    expect(sqlText(queryCalls[0]?.[0])).toContain('FROM "ReminderPolicy"');
    expect(sqlText(queryCalls[1]?.[0])).toContain('FROM "ReminderRule"');
  });
});

describe("lockRestoredReports — lifecycle restore barrier", () => {
  it("deduplicates and sorts report locks before period writes", async () => {
    const tx = { $queryRaw: vi.fn().mockResolvedValue([]) };

    await lockRestoredReports(tx as never, [REPORT_ID, USER_ID, REPORT_ID]);

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const queryCalls: readonly unknown[][] = vi.mocked(tx.$queryRaw).mock.calls;
    expect(sqlText(queryCalls[0]?.[0])).toContain('FROM "Report"');
    expect(sqlText(queryCalls[0]?.[0])).toContain("FOR UPDATE");
  });
});
