import { rejectWith } from "@weeklyreport/shared/test-utils";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import {
  AdminProjectNotFoundError,
  AdminReminderPolicyNotFoundError,
  AdminReportingGroupNotFoundError,
  AdminUserConflictError,
  AdminUserNotFoundError,
  AdminUserPublishedHistoryError,
} from "../admin-reopen-request-lifecycle/admin-shared";
import { AdminPrismaRepository } from "./admin.prisma-repository";

// Group-scope where-clause pinning lives at this repository boundary.
// removeUser/deactivateUser run in a transaction that first locks the active
// administrators; the stub returns none, so the last-admin guard stays quiet.
function withTransaction(base: object): PrismaService {
  const prisma = {
    stageAssignment: { count: vi.fn(() => Promise.resolve(0)) },
    ...base,
    $queryRaw: vi.fn(() => Promise.resolve([])),
    $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(prisma)),
  };
  return prisma as unknown as PrismaService;
}

describe("AdminPrismaRepository — deactivate/activate, stages", () => {
  it("removeUser reports a published-report reference before deleting", async () => {
    const deleteMany = vi.fn();
    const stageCount = vi.fn();
    const sectionCount = vi.fn();
    const projectLeadCount = vi.fn();
    const repo = new AdminPrismaRepository(
      withTransaction({
        report: {
          findFirst: vi.fn(() => Promise.resolve({ id: "report-1" })),
        },
        stageAssignment: { count: stageCount },
        reportSection: { count: sectionCount },
        projectLead: { count: projectLeadCount },
        user: { deleteMany },
      }),
    );

    await expect(repo.removeUser("publisher-1")).rejects.toBeInstanceOf(
      AdminUserPublishedHistoryError,
    );
    expect(stageCount).not.toHaveBeenCalled();
    expect(sectionCount).not.toHaveBeenCalled();
    expect(projectLeadCount).not.toHaveBeenCalled();
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("removeUser reports a publication that wins the guard/delete race", async () => {
    const findFirst = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "report-raced" });
    const repo = new AdminPrismaRepository(
      withTransaction({
        report: { findFirst },
        reportSection: { count: vi.fn(() => Promise.resolve(0)) },
        projectLead: { count: vi.fn(() => Promise.resolve(0)) },
        user: {
          deleteMany: vi.fn(() => rejectWith({ code: "P2003" })),
        },
      }),
    );

    await expect(repo.removeUser("publisher-1")).rejects.toMatchObject({
      name: "AdminUserPublishedHistoryError",
      message: "User is retained by published report report-raced; deactivate the user instead.",
    });
    expect(findFirst).toHaveBeenCalledTimes(2);
  });

  it.each([
    { references: "sections", sectionCount: 1, projectLeadCount: 0 },
    { references: "project leads", sectionCount: 0, projectLeadCount: 1 },
  ])(
    "removeUser reports a conflict when $references still reference the user",
    async ({ sectionCount, projectLeadCount }) => {
      const deleteMany = vi.fn();
      const repo = new AdminPrismaRepository(
        withTransaction({
          report: { findFirst: vi.fn(() => Promise.resolve(null)) },
          reportSection: { count: vi.fn(() => Promise.resolve(sectionCount)) },
          projectLead: { count: vi.fn(() => Promise.resolve(projectLeadCount)) },
          user: { deleteMany },
        }),
      );

      await expect(repo.removeUser("lead-1")).rejects.toBeInstanceOf(AdminUserConflictError);
      expect(deleteMany).not.toHaveBeenCalled();
    },
  );

  it("removeUser reports a conflict when a racing reference rejects the delete", async () => {
    // A reference committed between the count check and the delete surfaces as
    // P2003; with no raced publication it is still an honest conflict.
    const findFirst = vi.fn(() => Promise.resolve(null));
    const repo = new AdminPrismaRepository(
      withTransaction({
        report: { findFirst },
        reportSection: { count: vi.fn(() => Promise.resolve(0)) },
        projectLead: { count: vi.fn(() => Promise.resolve(0)) },
        user: {
          deleteMany: vi.fn(() => rejectWith({ code: "P2003" })),
        },
      }),
    );

    await expect(repo.removeUser("lead-1")).rejects.toBeInstanceOf(AdminUserConflictError);
    expect(findFirst).toHaveBeenCalledTimes(2);
  });

  it("removeUser re-throws a non-P2003 delete failure unchanged", async () => {
    const original = new Error("connection reset");
    const repo = new AdminPrismaRepository(
      withTransaction({
        report: { findFirst: vi.fn(() => Promise.resolve(null)) },
        reportSection: { count: vi.fn(() => Promise.resolve(0)) },
        projectLead: { count: vi.fn(() => Promise.resolve(0)) },
        user: { deleteMany: vi.fn(() => Promise.reject(original)) },
      }),
    );

    await expect(repo.removeUser("lead-1")).rejects.toBe(original);
  });

  it("deactivateUser sets isActive=false", async () => {
    const update = vi.fn(() => Promise.resolve({}));
    const repo = new AdminPrismaRepository(
      withTransaction({
        user: { update },
      }),
    );

    await repo.deactivateUser("user-1");

    expect(update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { isActive: false },
    });
  });

  it("activateUser sets isActive=true", async () => {
    const update = vi.fn(() => Promise.resolve({}));
    const repo = new AdminPrismaRepository(
      withTransaction({
        user: { update },
      }),
    );

    await repo.activateUser("user-1");

    expect(update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { isActive: true },
    });
  });

  it.each(["deactivateUser", "activateUser"] as const)(
    "%s translates a missing-row P2025 into AdminUserNotFoundError",
    async (method) => {
      const repo = new AdminPrismaRepository(
        withTransaction({
          user: {
            update: vi.fn(() => rejectWith({ code: "P2025" })),
          },
        }),
      );

      await expect(repo[method]("missing-user")).rejects.toBeInstanceOf(AdminUserNotFoundError);
    },
  );

  it.each([
    {
      method: "deactivateUser",
      kind: "Error",
      rejection: new Error("connection reset"),
    },
    { method: "deactivateUser", kind: "null", rejection: null },
    { method: "deactivateUser", kind: "undefined", rejection: undefined },
    {
      method: "deactivateUser",
      kind: "primitive",
      rejection: "plain failure",
    },
    {
      method: "deactivateUser",
      kind: "non-P2025 object",
      rejection: { code: "P2003" },
    },
    {
      method: "activateUser",
      kind: "Error",
      rejection: new Error("connection reset"),
    },
    { method: "activateUser", kind: "null", rejection: null },
    { method: "activateUser", kind: "undefined", rejection: undefined },
    {
      method: "activateUser",
      kind: "primitive",
      rejection: "plain failure",
    },
    {
      method: "activateUser",
      kind: "non-P2025 object",
      rejection: { code: "P2003" },
    },
  ] as const)("$method re-throws a $kind rejection unchanged", async ({ method, rejection }) => {
    const repo = new AdminPrismaRepository(
      withTransaction({
        user: {
          update: vi.fn(() => rejectWith(rejection)),
        },
      }),
    );

    await expect(repo[method]("user-1")).rejects.toBe(rejection);
  });

  it("listStages orders by sortOrder asc", async () => {
    const findMany = vi.fn(() => Promise.resolve([]));
    const repo = new AdminPrismaRepository({
      stage: { findMany },
    } as unknown as PrismaService);

    await repo.listStages();

    expect(findMany).toHaveBeenCalledWith({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, sortOrder: true },
    });
  });

  it("deleteReminderPolicy relies on one cascading policy delete", async () => {
    const policyDelete = vi.fn(() => Promise.resolve({ id: "policy-1" }));
    const ruleDeleteMany = vi.fn();
    const repo = new AdminPrismaRepository({
      reminderPolicy: { delete: policyDelete },
      reminderRule: { deleteMany: ruleDeleteMany },
    } as unknown as PrismaService);

    await expect(repo.deleteReminderPolicy("policy-1")).resolves.toBeUndefined();
    expect(policyDelete).toHaveBeenCalledWith({ where: { id: "policy-1" } });
    expect(ruleDeleteMany).not.toHaveBeenCalled();
  });

  it.each([
    {
      method: "removeProject",
      delegate: {
        project: {
          update: vi.fn(() => rejectWith({ code: "P2025" })),
        },
      },
      errorClass: AdminProjectNotFoundError,
    },
    {
      method: "archiveReportingGroup",
      delegate: {
        reportingGroup: {
          update: vi.fn(() => rejectWith({ code: "P2025" })),
        },
      },
      errorClass: AdminReportingGroupNotFoundError,
    },
    {
      method: "deleteReminderPolicy",
      delegate: {
        reminderPolicy: {
          delete: vi.fn(() => rejectWith({ code: "P2025" })),
        },
      },
      errorClass: AdminReminderPolicyNotFoundError,
    },
  ] as const)(
    "$method translates a missing-row P2025 into a typed not-found error",
    async ({ method, delegate, errorClass }) => {
      const prisma = {
        ...delegate,
        $transaction: (run: (tx: unknown) => Promise<unknown>) =>
          run({
            ...delegate,
            $queryRaw: vi.fn().mockResolvedValue([]),
            reportingGroup: {
              ...("reportingGroup" in delegate ? delegate.reportingGroup : {}),
              findMany: vi.fn().mockResolvedValue([]),
            },
          }),
      };
      const repo = new AdminPrismaRepository(prisma as unknown as PrismaService);

      await expect(repo[method]("missing-id")).rejects.toBeInstanceOf(errorClass);
    },
  );

  it.each([
    { method: "removeProject", delegateKey: "project", verb: "update" },
    {
      method: "archiveReportingGroup",
      delegateKey: "reportingGroup",
      verb: "update",
    },
    {
      method: "deleteReminderPolicy",
      delegateKey: "reminderPolicy",
      verb: "delete",
    },
  ] as const)(
    "$method re-throws a non-P2025 rejection unchanged",
    async ({ method, delegateKey, verb }) => {
      const rejection = new Error("connection reset");
      const delegate = {
        [delegateKey]: {
          [verb]: vi.fn(() => Promise.reject(rejection)),
        },
      };
      const repo = new AdminPrismaRepository({
        ...delegate,
        $transaction: (run: (tx: unknown) => Promise<unknown>) =>
          run({
            ...delegate,
            $queryRaw: vi.fn().mockResolvedValue([]),
            reportingGroup: {
              ...delegate.reportingGroup,
              findMany: vi.fn().mockResolvedValue([]),
            },
          }),
      } as unknown as PrismaService);

      await expect(repo[method]("id-1")).rejects.toBe(rejection);
    },
  );

  it("listStageAssignmentCounts maps the groupBy rows", async () => {
    const groupBy = vi.fn(() => Promise.resolve([{ projectId: "p1", _count: { _all: 4 } }]));
    const repo = new AdminPrismaRepository({
      stageAssignment: { groupBy },
    } as unknown as PrismaService);

    await expect(repo.listStageAssignmentCounts()).resolves.toEqual([
      { projectId: "p1", count: 4 },
    ]);
  });
});
