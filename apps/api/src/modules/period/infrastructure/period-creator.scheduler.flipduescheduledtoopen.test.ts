import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import { sqlText, W, W_END } from "./period-creator.scheduler.fixtures.js";
import { flipDueScheduledToOpen } from "./period-creator.scheduler.js";

interface FlipReportStub {
  findMany: ReturnType<typeof vi.fn>;
  updateMany: ReturnType<typeof vi.fn>;
}

function makeFlipPrisma(report: FlipReportStub, policies: readonly object[] = []) {
  const $queryRaw = vi.fn((query: unknown) =>
    sqlText(query).includes('FROM "ReminderPolicy"')
      ? policies
      : [
          {
            id: "s1",
            deadline: new Date("2026-05-16T18:00:00.000Z"),
            periodState: "open",
            status: "draft",
            periodStatus: "open",
            archived: false,
          },
        ],
  );
  const reminderRule = {
    findFirst: vi.fn().mockResolvedValue(null),
    updateMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn().mockResolvedValue({ id: "rule-v1" }),
  };
  const tx = {
    $queryRaw,
    report,
    reminderRule,
  };
  return {
    report,
    $queryRaw,
    reminderRule,
    $transaction: vi.fn((callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  };
}

describe("flipDueScheduledToOpen", () => {
  const now = new Date("2026-05-12T00:05:00.000Z");

  it("opens a row that is still scheduled via the governed transition", async () => {
    const report: FlipReportStub = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "s1",
          periodStart: W,
          periodEnd: W_END,
          status: "draft",
          periodStatus: "open",
          archived: false,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
        },
      ]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    };
    const logger = { log: vi.fn(), warn: vi.fn() };
    const policy = {
      id: "policy-1",
      kind: "deadline",
      offsetMinutes: -180,
      timezone: "Europe/Moscow",
      audience: "LEAD_WITH_DRAFT",
      active: true,
      validFrom: new Date("2026-01-01T00:00:00.000Z"),
      validUntil: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    const prisma = makeFlipPrisma(report, [policy]);

    await flipDueScheduledToOpen(prisma as unknown as PrismaService, now, logger);

    expect(report.updateMany).toHaveBeenCalledWith({
      where: {
        id: "s1",
        periodState: "scheduled",
        periodStart: { equals: W, lte: now },
        periodEnd: W_END,
        status: "draft",
        periodStatus: "open",
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      },
      data: {
        periodState: "open",
        status: "draft",
        periodStatus: "open",
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      },
    });
    expect(logger.log).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    const createArgs = prisma.reminderRule.create.mock.calls[0]?.[0] as unknown as {
      data: Record<string, unknown>;
    };
    expect(createArgs.data).toMatchObject({
      reportId: "s1",
      policyId: policy.id,
      status: "active",
    });
  });

  it("logs and skips a row concurrently transitioned away from scheduled", async () => {
    const report: FlipReportStub = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "s1",
          periodStart: W,
          periodEnd: W_END,
          status: "draft",
          periodStatus: "open",
          archived: false,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
        },
      ]),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    };
    const logger = { log: vi.fn(), warn: vi.fn() };
    const prisma = makeFlipPrisma(report);

    await flipDueScheduledToOpen(prisma as unknown as PrismaService, now, logger);

    const updateArgs = report.updateMany.mock.calls[0]?.[0] as unknown as {
      where: Record<string, unknown>;
    };
    expect(updateArgs.where).toMatchObject({
      id: "s1",
      periodState: "scheduled",
      periodStart: { equals: W, lte: now },
      periodEnd: W_END,
      status: "draft",
      periodStatus: "open",
      archived: false,
      autoPublished: false,
      autoArchived: false,
      publishedAt: null,
      publishedById: null,
      reopenedAt: null,
    });
    expect(logger.log).toHaveBeenCalledWith(
      expect.stringContaining("transitioned away from scheduled"),
    );
    expect(logger.warn).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it("does not open a row moved into the future after the due scan", async () => {
    const updateMany = vi.fn().mockImplementation(() => {
      // Deterministic interleaving: the admin edit commits between findMany
      // and the scheduler CAS, moving the same scheduled row to the future.
      return { count: 0 };
    });
    const report: FlipReportStub = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "s1",
          periodStart: W,
          periodEnd: W_END,
          status: "draft",
          periodStatus: "open",
          archived: false,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
        },
      ]),
      updateMany,
    };

    await flipDueScheduledToOpen(makeFlipPrisma(report) as unknown as PrismaService, now, {
      log: vi.fn(),
      warn: vi.fn(),
    });

    const updateArgs = updateMany.mock.calls[0]?.[0] as unknown as {
      where: Record<string, unknown>;
    };
    expect(updateArgs.where).toMatchObject({
      periodStart: { equals: W, lte: now },
      periodEnd: W_END,
    });
  });

  it("re-throws an unrelated error and aborts the tick", async () => {
    const report: FlipReportStub = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "s1",
          periodStart: W,
          periodEnd: W_END,
          status: "draft",
          periodStatus: "open",
          archived: false,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
        },
      ]),
      updateMany: vi.fn().mockRejectedValue(new Error("db down")),
    };

    await expect(
      flipDueScheduledToOpen(makeFlipPrisma(report) as unknown as PrismaService, now, {
        log: vi.fn(),
        warn: vi.fn(),
      }),
    ).rejects.toThrow("db down");
  });
});
