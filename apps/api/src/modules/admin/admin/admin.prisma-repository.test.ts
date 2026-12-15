import { Prisma } from "@prisma/client";
import { callUnchecked } from "@weeklyreport/shared/test-utils";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { createNullLogger } from "../../../lib/logger/logger.js";
import type { PolicyApplicatorService } from "../../reminders/index.js";
import {
  AdminGroupProductConflictError,
  AdminPeriodOverlapError,
  AdminUserConflictError,
  AdminUserReportingGroupRequiredError,
} from "../admin-reopen-request-lifecycle/admin-shared";
import { AdminPrismaRepository } from "./admin.prisma-repository";

// Manual create must reach PolicyApplicatorService like saveSnapshot does.
describe("AdminPrismaRepository.createPeriodManual — reminder parity", () => {
  const CREATED = {
    id: "report-1",
    periodStart: new Date("2026-07-06T00:00:00.000Z"),
    periodEnd: new Date("2026-07-12T23:59:59.999Z"),
    deadline: new Date("2026-07-10T15:00:00.000Z"),
    periodState: "open" as const,
  };

  const INPUT = {
    periodStart: CREATED.periodStart,
    periodEnd: CREATED.periodEnd,
    deadline: CREATED.deadline,
    weekLabel: null,
    periodState: "open" as const,
  };

  function fakePrisma() {
    return {
      report: { create: vi.fn(() => Promise.resolve(CREATED)) },
    } as unknown as PrismaService;
  }

  function fakeApplicator() {
    return {
      applyToPeriod: vi.fn(() => Promise.resolve({ created: 0, updated: 0, skipped: 0 })),
    } as unknown as PolicyApplicatorService;
  }

  it("applies reminder policies to the freshly-created period, forwarding now", async () => {
    const applicator = fakeApplicator();
    const repo = new AdminPrismaRepository(fakePrisma(), applicator);
    // A backfill: the new period's deadline is already past relative to `now`.
    // The repository must forward `now` so the applicator drops elapsed
    // reminders; dropping it would arm them to fire stale on the next tick.
    const now = new Date("2026-07-20T12:00:00.000Z");

    const result = await repo.createPeriodManual(INPUT, now);

    expect(result).toEqual(CREATED);
    expect(applicator.applyToPeriod).toHaveBeenCalledTimes(1);
    expect(applicator.applyToPeriod).toHaveBeenCalledWith(CREATED.id, now);
  });

  it("still mints the period when no applicator is wired", async () => {
    const repo = new AdminPrismaRepository(fakePrisma());

    const result = await repo.createPeriodManual(INPUT);

    expect(result).toEqual(CREATED);
  });

  it("returns the committed period and logs an applicator failure", async () => {
    // The period row already committed when the post-create hook runs, so an
    // applicator failure is reported to the hourly missing-rule repair sweep,
    // not propagated as a create failure.
    const applicator = {
      applyToPeriod: vi.fn(() => Promise.reject(new Error("reminders DB down"))),
    } as unknown as PolicyApplicatorService;
    const logger = { ...createNullLogger(), error: vi.fn() };
    const repo = new AdminPrismaRepository(fakePrisma(), applicator, logger);

    const result = await repo.createPeriodManual(INPUT);

    expect(result).toEqual(CREATED);
    expect(logger.error).toHaveBeenCalledWith(
      "post-commit reminder policy application failed",
      expect.objectContaining({
        phase: "create-period-manual",
        committed: true,
        reportIds: [CREATED.id],
      }),
    );
  });

  it.each(["published", "archived", "widened-state"] as const)(
    "rejects direct repository state %s before persistence",
    async (periodState) => {
      const prisma = fakePrisma();
      const repo = new AdminPrismaRepository(prisma);
      const widenedInput = { ...INPUT, periodState };
      expectTypeOf(widenedInput).not.toExtend<
        Parameters<AdminPrismaRepository["createPeriodManual"]>[0]
      >();

      await expect(
        callUnchecked(repo.createPeriodManual, repo, [widenedInput]),
      ).rejects.toMatchObject({
        name: "ZodError",
      });
      expect(prisma.report.create).not.toHaveBeenCalled();
    },
  );
});

// Both rollout-era and current database guards map to the same domain outcome.
describe("AdminPrismaRepository period writers — overlap translation", () => {
  function periodUpdatePrisma(error: unknown): PrismaService {
    const report = {
      updateMany: vi.fn(() =>
        Promise.reject(error instanceof Error ? error : new Error(String(error), { cause: error })),
      ),
      findUniqueOrThrow: vi.fn(),
    };
    return {
      $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) =>
        run({
          $executeRaw: vi.fn().mockResolvedValue(0),
          $queryRaw: vi.fn(() =>
            Promise.resolve([
              {
                status: "draft",
                periodState: "open",
                periodStatus: "open",
                archived: false,
                autoPublished: false,
                autoArchived: false,
                publishedAt: null,
                publishedById: null,
                reopenedAt: null,
                periodStart: INPUT.periodStart,
                periodEnd: INPUT.periodEnd,
                deadline: INPUT.deadline,
                weekLabel: null,
              },
            ]),
          ),
          report,
        }),
      ),
    } as unknown as PrismaService;
  }

  function periodOverlapP2039(): Prisma.PrismaClientKnownRequestError {
    return new Prisma.PrismaClientKnownRequestError(
      'Database error. Code: `23P01`. Message: `conflicting key value violates exclusion constraint "Report_no_live_period_overlap"`',
      {
        code: "P2039",
        clientVersion: "test",
        meta: {
          driverAdapterError: {
            cause: {
              kind: "postgres",
              originalCode: "23P01",
              originalMessage:
                'conflicting key value violates exclusion constraint "Report_no_live_period_overlap"',
            },
          },
        },
      },
    );
  }

  const INPUT = {
    periodStart: new Date("2026-07-06T00:00:00.000Z"),
    periodEnd: new Date("2026-07-12T23:59:59.999Z"),
    deadline: new Date("2026-07-10T15:00:00.000Z"),
    weekLabel: null,
    periodState: "open" as const,
  };

  it("createPeriodManual: adapter range P2039 → AdminPeriodOverlapError", async () => {
    const prisma = {
      report: { create: vi.fn(() => Promise.reject(periodOverlapP2039())) },
    } as unknown as PrismaService;
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.createPeriodManual(INPUT)).rejects.toBeInstanceOf(AdminPeriodOverlapError);
  });

  it("updatePeriodManual: adapter range P2039 → AdminPeriodOverlapError", async () => {
    const prisma = periodUpdatePrisma(periodOverlapP2039());
    const repo = new AdminPrismaRepository(prisma);

    await expect(
      repo.updatePeriodManual({
        reportId: "report-1",
        expectedPeriodState: "open",
        expectedEnvelope: INPUT,
        data: { periodStart: INPUT.periodStart, periodEnd: INPUT.periodEnd },
      }),
    ).rejects.toBeInstanceOf(AdminPeriodOverlapError);
  });

  it("unarchivePeriod: range exclusion when unarchiving into an overlap → AdminPeriodOverlapError", async () => {
    const findUnique = vi.fn(() =>
      Promise.resolve({
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        status: "draft",
        periodState: "archived",
        periodStatus: "open",
        archived: true,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      }),
    );
    const updateMany = vi.fn(() => Promise.reject(periodOverlapP2039()));
    const prisma = {
      $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) =>
        run({
          $queryRaw: vi.fn(() => Promise.resolve([])),
          report: { findUnique, updateMany },
        }),
      ),
    } as unknown as PrismaService;
    const repo = new AdminPrismaRepository(prisma);

    await expect(
      repo.unarchivePeriod("report-1", new Date("2026-08-30T12:00:00.000Z")),
    ).rejects.toBeInstanceOf(AdminPeriodOverlapError);
  });

  it("re-throws a non-P2039 error unchanged (an unrelated failure is not masked)", async () => {
    const prisma = {
      report: {
        create: vi.fn(() => Promise.reject(new Error("connection reset"))),
      },
    } as unknown as PrismaService;
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.createPeriodManual(INPUT)).rejects.toThrow("connection reset");
  });
});

describe("AdminPrismaRepository.findOverlappingPeriod", () => {
  it("limits the friendly precheck to the same live states as the database constraint", async () => {
    const findFirst = vi.fn(() => Promise.resolve(null));
    const prisma = {
      report: { findFirst },
    } as unknown as PrismaService;
    const repo = new AdminPrismaRepository(prisma);
    const periodStart = new Date("2026-08-03T00:00:00.000Z");
    const periodEnd = new Date("2026-08-09T23:59:59.999Z");

    await expect(
      repo.findOverlappingPeriod({
        periodStart,
        periodEnd,
        excludeId: "report-being-edited",
      }),
    ).resolves.toBeNull();

    expect(findFirst).toHaveBeenCalledWith({
      where: {
        periodState: { in: ["scheduled", "open"] },
        periodStart: { lte: periodEnd },
        periodEnd: { gte: periodStart },
        NOT: { id: "report-being-edited" },
      },
      orderBy: { periodStart: "desc" },
      select: { id: true, periodStart: true, periodEnd: true },
    });
  });
});

// Product attach: idempotent win vs domain conflict; user identity race → conflict.
describe("AdminPrismaRepository entity writers — P2002 race handling", () => {
  const PRODUCT_INPUT = {
    groupId: "a0000000-0000-4000-8000-000000000301",
    productId: "a0000000-0000-4000-8000-000000000201",
  };
  const WINNING_EDGE = {
    id: "a0000000-0000-4000-8000-000000000401",
    ...PRODUCT_INPUT,
    createdAt: new Date("2026-07-15T10:00:00.000Z"),
  };
  const USER_INPUT = {
    id: "a0000000-0000-4000-8000-000000000101",
    email: "identity@test.local",
    name: "Identity User",
    lastName: "Identity",
    firstName: "User",
    middleName: null,
    position: null,
    role: "viewer" as const,
    reportingGroupId: null,
    isActive: true,
  };

  function uniqueViolation(target: string): Prisma.PrismaClientKnownRequestError {
    return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "test",
      meta: { target },
    });
  }

  it("attachProductToGroup returns the concurrent winner for the same group", async () => {
    const leadId = "a0000000-0000-4000-8000-000000000101";
    const prisma = {
      $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(prisma)),
      $queryRaw: vi.fn(() => Promise.resolve([{ id: leadId }])),
      project: {
        findUnique: vi.fn().mockResolvedValue({ leadId }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ leadId }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          role: "lead",
          reportingGroupId: PRODUCT_INPUT.groupId,
        }),
      },
      groupProduct: {
        findUnique: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(WINNING_EDGE),
        create: vi.fn(() => Promise.reject(uniqueViolation("GroupProduct_productId_key"))),
      },
    } as unknown as PrismaService;
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.attachProductToGroup(PRODUCT_INPUT)).resolves.toEqual(WINNING_EDGE);
  });

  it("attachProductToGroup reports a concurrent winner in another group", async () => {
    const otherGroupId = "a0000000-0000-4000-8000-000000000302";
    const prisma = {
      $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(prisma)),
      $queryRaw: vi.fn(() => Promise.resolve([{ id: "lead-1" }])),
      project: {
        findUnique: vi.fn().mockResolvedValue({ leadId: "lead-1" }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ leadId: "lead-1" }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          role: "lead",
          reportingGroupId: PRODUCT_INPUT.groupId,
        }),
      },
      groupProduct: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ ...WINNING_EDGE, groupId: otherGroupId }),
        create: vi.fn(() => Promise.reject(uniqueViolation("GroupProduct_productId_key"))),
      },
      reportingGroup: {
        findUnique: vi.fn(() => Promise.resolve({ name: "Other Group" })),
      },
    } as unknown as PrismaService;
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.attachProductToGroup(PRODUCT_INPUT)).rejects.toBeInstanceOf(
      AdminGroupProductConflictError,
    );
  });

  it.each(["User_email_key", "User_samlId_key"])(
    "upsertUser translates a %s collision to AdminUserConflictError",
    async (target) => {
      const prisma = {
        $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(prisma)),
        // First the active-admin set (none), then the user row lock.
        $queryRaw: vi
          .fn()
          .mockResolvedValueOnce([])
          .mockResolvedValue([{ id: USER_INPUT.id }]),
        project: { findMany: vi.fn().mockResolvedValue([]) },
        projectActivityLead: { findMany: vi.fn().mockResolvedValue([]) },
        reportingGroup: { findMany: vi.fn().mockResolvedValue([]) },
        user: {
          upsert: vi.fn(() => Promise.reject(uniqueViolation(target))),
        },
      } as unknown as PrismaService;
      const repo = new AdminPrismaRepository(prisma);

      await expect(repo.upsertUser(USER_INPUT)).rejects.toBeInstanceOf(AdminUserConflictError);
    },
  );

  it("upsertUser fails loud for a non-viewer with no reporting group, never manufacturing one", async () => {
    const upsert = vi.fn(() => Promise.reject(new Error("must not be reached")));
    const prisma = {
      user: { upsert },
      reportingGroup: { findFirst: vi.fn() },
    } as unknown as PrismaService;
    const repo = new AdminPrismaRepository(prisma);

    await expect(
      repo.upsertUser({
        ...USER_INPUT,
        role: "lead",
        reportingGroupId: null,
      }),
    ).rejects.toBeInstanceOf(AdminUserReportingGroupRequiredError);
    expect(upsert).not.toHaveBeenCalled();
    expect(prisma.reportingGroup.findFirst).not.toHaveBeenCalled();
  });

  it("attachProductToGroup re-throws a non-P2002 error unchanged", async () => {
    const original = new Error("connection reset");
    const prisma = {
      $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(prisma)),
      $queryRaw: vi.fn(() => Promise.resolve([{ id: "lead-1" }])),
      project: {
        findUnique: vi.fn().mockResolvedValue({ leadId: "lead-1" }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({ leadId: "lead-1" }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          role: "lead",
          reportingGroupId: PRODUCT_INPUT.groupId,
        }),
      },
      groupProduct: {
        findUnique: vi.fn(() => Promise.resolve(null)),
        create: vi.fn(() => Promise.reject(original)),
      },
    } as unknown as PrismaService;
    const repo = new AdminPrismaRepository(prisma);

    await expect(repo.attachProductToGroup(PRODUCT_INPUT)).rejects.toBe(original);
  });
});
