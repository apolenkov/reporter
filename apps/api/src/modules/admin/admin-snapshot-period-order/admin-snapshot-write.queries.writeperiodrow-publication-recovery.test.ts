import {
  adminSnapshotReminderExecutionSchema,
  adminSnapshotReminderRuleSchema,
  adminSnapshotSchema,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { writePeriodRow } from "../admin-entity-write.queries.js";
import {
  executionCreatedAt,
  executionUpdatedAt,
  GROUP_ID,
  PROJECT_ID,
  recoveryExecution,
  REPORT_ID,
  requiredDateRecoverySnapshot,
  USER_ID,
} from "./admin-snapshot-write.queries.fixtures.js";
import { saveSnapshot } from "./admin-snapshot-write.queries.js";

describe("writePeriodRow — publication recovery", () => {
  it("writes the validated immutable snapshot with the restored lifecycle", async () => {
    const report = {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue(undefined),
      update: vi.fn(),
    };
    const snapshot = {
      reportId: "55555555-5555-4555-8555-555555555555",
      periodStart: new Date("2026-04-13T00:00:00.000Z"),
      periodEnd: new Date("2026-04-19T23:59:59.000Z"),
      deadline: null,
      status: "published",
      publishedAt: new Date("2026-04-19T15:00:00.000Z"),
      publishedById: null,
      publishedByName: null,
      portfolioOverview: {
        status: "green",
        totals: { green: 0, yellow: 0, red: 0 },
      },
      sections: [],
    } as const;

    await writePeriodRow({ report } as never, {
      id: snapshot.reportId,
      periodStart: new Date("2026-04-13T00:00:00.000Z"),
      periodEnd: new Date("2026-04-19T23:59:59.000Z"),
      deadline: null,
      weekLabel: "Apr 13–19",
      status: "published",
      periodState: "published",
      periodStatus: "published",
      archived: false,
      autoPublished: false,
      autoArchived: false,
      publishedAt: new Date("2026-04-19T15:00:00.000Z"),
      publishedById: null,
      reopenedAt: null,
      publishedSnapshot: snapshot,
    });

    const snapshotMatcher: unknown = expect.objectContaining({
      reportId: snapshot.reportId,
      status: "published",
    });
    const dataMatcher: unknown = expect.objectContaining({
      publishedSnapshot: snapshotMatcher,
      weekLabel: "Apr 13–19",
    });
    const createMatcher: unknown = expect.objectContaining({
      data: dataMatcher,
    });
    expect(report.create).toHaveBeenCalledWith(createMatcher);
  });
});

describe("saveSnapshot — lifecycle ordering", () => {
  const secondId = "c53fa220-7098-4927-862b-abd7c124082b";
  it.each([
    { owners: { leadId: USER_ID, leadName: "Lead Example" }, ids: [USER_ID] },
    { owners: { leadIds: [] }, ids: [] },
    { owners: { leadIds: [USER_ID, secondId] }, ids: [USER_ID, secondId] },
  ])(
    "restores period lifecycle before reconciling project assignments $ids",
    async ({ owners, ids }) => {
      const events: string[] = [];
      const lead = {
        name: "Lead Example",
        lastName: "Lead",
        firstName: "Example",
        middleName: null,
        position: null,
        role: "lead",
        reportingGroupId: GROUP_ID,
        reportingGroupName: "Recovery Group",
        isActive: true,
      };
      const snapshot = {
        users: [
          { ...lead, id: USER_ID, email: "lead@example.test" },
          { ...lead, id: secondId, email: "second@example.test" },
        ],
        groups: [
          {
            id: GROUP_ID,
            name: "Recovery Group",
            description: null,
            archived: false,
            headUserId: null,
          },
        ],
        projects: [
          {
            id: PROJECT_ID,
            name: "Recovered Project",
            archived: false,
            ...owners,
          },
        ],
        periods: [
          {
            id: REPORT_ID,
            periodStart: new Date("2026-04-13T00:00:00.000Z"),
            periodEnd: new Date("2026-04-19T23:59:59.000Z"),
            deadline: null,
            weekLabel: null,
            status: "draft",
            periodState: "open",
            periodStatus: "open",
            archived: false,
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
      const tx = {
        $executeRaw: vi.fn().mockResolvedValue(0),
        $queryRaw: vi.fn().mockResolvedValue([]),
        user: {
          findMany: vi.fn().mockResolvedValue([]),
          count: vi.fn().mockResolvedValue(0),
          create: vi.fn().mockResolvedValue(undefined),
        },
        reportingGroup: {
          findMany: vi.fn().mockResolvedValue([]),
          create: vi.fn().mockResolvedValue(undefined),
          update: vi.fn().mockResolvedValue(undefined),
        },
        project: {
          findMany: vi.fn().mockResolvedValue([]),
          upsert: vi.fn().mockResolvedValue(undefined),
        },
        projectLead: { create: vi.fn().mockResolvedValue(undefined) },
        report: {
          findMany: vi.fn((query?: { where?: { OR?: unknown } }) => {
            if (query?.where?.OR !== undefined) events.push("project-assignment-reconciliation");
            return [];
          }),
          findUnique: vi.fn().mockResolvedValue({ id: REPORT_ID }),
          update: vi.fn().mockImplementation(() => {
            events.push("period-lifecycle-restored");
          }),
        },
        reminderRule: { findMany: vi.fn().mockResolvedValue([]) },
        publishedSearchDocument: {
          deleteMany: vi.fn().mockResolvedValue(undefined),
        },
        publishedSectionScope: {
          deleteMany: vi.fn().mockResolvedValue(undefined),
        },
      };
      const transaction = vi
        .fn()
        .mockImplementationOnce(async (callback: (client: unknown) => Promise<unknown>) =>
          callback(tx),
        )
        .mockResolvedValueOnce(snapshot);

      await saveSnapshot(
        { $transaction: transaction } as unknown as PrismaService,
        snapshot as never,
      );

      expect(events).toEqual(["period-lifecycle-restored", "project-assignment-reconciliation"]);
      expect(tx.projectLead.create.mock.calls).toEqual(
        ids.map((leadId) => [{ data: { projectId: PROJECT_ID, leadId } }]),
      );
    },
  );
});

describe("mandatory recovery dates before restore", () => {
  it.each(["createdAt", "updatedAt"] as const)(
    "rejects null %s at the real snapshot boundary before the transaction",
    async (field) => {
      const snapshot = requiredDateRecoverySnapshot();
      expect(adminSnapshotSchema.safeParse(snapshot).success).toBe(true);
      const invalid = {
        ...snapshot,
        reminderExecutions: [{ ...recoveryExecution, [field]: null }],
      };
      const result = adminSnapshotSchema.safeParse(invalid);
      expect(result.success).toBe(false);
      expect(result.error?.issues).toEqual([
        expect.objectContaining({ path: ["reminderExecutions", 0, field] }),
      ]);
      const transaction = vi.fn().mockRejectedValue(new Error("transaction entered"));
      await expect(
        saveSnapshot({ $transaction: transaction } as unknown as PrismaService, invalid),
      ).rejects.toBeInstanceOf(ZodError);
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it.each(["fireAt", "deadline"] as const)(
    "refuses null required rule %s without relying on cross-reference checks",
    (field) => {
      const rule = requiredDateRecoverySnapshot().reminderRules[0];
      expect(adminSnapshotReminderRuleSchema.safeParse({ ...rule, [field]: null }).success).toBe(
        false,
      );
    },
  );

  it.each(["scheduledFor", "createdAt", "updatedAt"] as const)(
    "refuses null mandatory execution %s without changing nullable sentAt",
    (field) => {
      expect(
        adminSnapshotReminderExecutionSchema.safeParse({
          ...recoveryExecution,
          [field]: null,
        }).success,
      ).toBe(false);
    },
  );

  it("preserves Date and ISO snapshot instants and enters the restore transaction for valid input", async () => {
    const snapshot = requiredDateRecoverySnapshot();
    const parsed = adminSnapshotSchema.parse(JSON.parse(JSON.stringify(snapshot)));
    expect(parsed.reminderExecutions[0]?.createdAt.getTime()).toBe(executionCreatedAt.getTime());
    expect(parsed.reminderExecutions[0]?.updatedAt.getTime()).toBe(executionUpdatedAt.getTime());
    expect(parsed.reminderExecutions[0]?.sentAt).toBeNull();
    const transaction = vi.fn().mockRejectedValue(new Error("transaction entered"));
    await expect(
      saveSnapshot({ $transaction: transaction } as unknown as PrismaService, parsed),
    ).rejects.toThrow("transaction entered");
    expect(transaction).toHaveBeenCalledOnce();
  });

  it("does not introduce an epoch minimum and retains invalid/omitted date rejection", () => {
    expect(
      adminSnapshotReminderExecutionSchema.safeParse({
        ...recoveryExecution,
        createdAt: new Date(0),
        updatedAt: "1970-01-01T00:00:00.000Z",
      }).success,
    ).toBe(true);
    expect(
      adminSnapshotReminderExecutionSchema.safeParse({
        ...recoveryExecution,
        createdAt: undefined,
      }).success,
    ).toBe(false);
    expect(
      adminSnapshotReminderExecutionSchema.safeParse({
        ...recoveryExecution,
        updatedAt: "invalid",
      }).success,
    ).toBe(false);
  });
});

it("rejects a contradictory autoArchive recovery flag before its transaction", async () => {
  const periodStart = new Date("2026-04-06T00:00:00.000Z");
  const periodEnd = new Date("2026-04-12T23:59:59.000Z");
  const publishedAt = new Date("2026-04-13T09:00:00.000Z");
  const period = {
    id: REPORT_ID,
    periodStart,
    periodEnd,
    deadline: null,
    weekLabel: null,
    status: "published",
    periodState: "published",
    periodStatus: "published",
    archived: false,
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
  };
  const snapshot = {
    users: [],
    groups: [],
    projects: [],
    periods: [period],
    reminderRules: [],
    reminderExecutions: [],
    policies: [],
  };
  expect(adminSnapshotSchema.safeParse(snapshot).success).toBe(true);
  const transaction = vi.fn().mockRejectedValue(new Error("transaction entered"));
  const invalid = { ...snapshot, periods: [{ ...period, autoArchived: true }] };
  const parsed = adminSnapshotSchema.safeParse(invalid);
  expect(parsed.success).toBe(false);
  expect(parsed.error?.issues).toEqual([
    expect.objectContaining({ path: ["periods", 0, "autoArchived"] }),
  ]);
  await expect(
    saveSnapshot({ $transaction: transaction } as unknown as PrismaService, invalid as never),
  ).rejects.toBeInstanceOf(ZodError);
  expect(transaction).not.toHaveBeenCalled();
});
