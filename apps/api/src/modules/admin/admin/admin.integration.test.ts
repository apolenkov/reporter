import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger";
import { createPauseGate, pauseBeforeTransaction } from "../../../test-utils/paused-prisma.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  seedTestData,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { lockAllReminderPolicies } from "../../reminders/index.js";
import {
  AdminAccessError,
  AdminPeriodNotFoundError,
  AdminPeriodStaleStateError,
} from "../admin-reopen-request-lifecycle/admin-shared.js";
import { PeriodAdminService } from "../jobs/period-admin.service.js";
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

  type PublishedSnapshotOverrides = Pick<
    Parameters<typeof publishedSnapshotFixture>[0],
    "publishedAt"
  > &
    Partial<
      Omit<
        Parameters<typeof publishedSnapshotFixture>[0],
        "reportId" | "periodStart" | "periodEnd" | "publishedAt"
      >
    >;
  const publishedSnapshot = (overrides: PublishedSnapshotOverrides) =>
    publishedSnapshotFixture({
      reportId: testData.report.id,
      periodStart: testData.report.periodStart,
      periodEnd: testData.report.periodEnd,
      ...overrides,
    });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  it("deletes a draft report and cascades its dependent rows", async () => {
    await repo.deleteReport(testData.report.id);

    await expect(
      prisma.report.findUnique({ where: { id: testData.report.id } }),
    ).resolves.toBeNull();
    await expect(
      prisma.reportSection.count({ where: { reportId: testData.report.id } }),
    ).resolves.toBe(0);
  });

  it("deletes carry-over lineage when the report is the source", async () => {
    const target = await prisma.report.create({
      data: {
        periodStart: new Date("2026-04-20T00:00:00.000Z"),
        periodEnd: new Date("2026-04-26T23:59:59.999Z"),
      },
    });
    const execution = await prisma.carryOverExecution.create({
      data: {
        sourceReportId: testData.report.id,
        targetReportId: target.id,
        dedupeKey: `${testData.report.id}:${target.id}`,
      },
    });
    await prisma.carryOverRecord.create({
      data: { executionId: execution.id, recordType: "item" },
    });

    await repo.deleteReport(testData.report.id);

    await expect(
      prisma.carryOverExecution.findUnique({ where: { id: execution.id } }),
    ).resolves.toBeNull();
    await expect(
      prisma.carryOverRecord.count({ where: { executionId: execution.id } }),
    ).resolves.toBe(0);
    await expect(prisma.report.findUnique({ where: { id: target.id } })).resolves.not.toBeNull();
  });

  it("deletes carry-over lineage when the report is the target", async () => {
    const source = await prisma.report.create({
      data: {
        periodStart: new Date("2026-03-30T00:00:00.000Z"),
        periodEnd: new Date("2026-04-05T23:59:59.999Z"),
      },
    });
    const execution = await prisma.carryOverExecution.create({
      data: {
        sourceReportId: source.id,
        targetReportId: testData.report.id,
        dedupeKey: `${source.id}:${testData.report.id}`,
      },
    });
    await prisma.carryOverRecord.create({
      data: { executionId: execution.id, recordType: "decision" },
    });

    await repo.deleteReport(testData.report.id);

    await expect(
      prisma.carryOverExecution.findUnique({ where: { id: execution.id } }),
    ).resolves.toBeNull();
    await expect(
      prisma.carryOverRecord.count({ where: { executionId: execution.id } }),
    ).resolves.toBe(0);
    await expect(prisma.report.findUnique({ where: { id: source.id } })).resolves.not.toBeNull();
  });

  it.each([
    [
      "published",
      {
        status: "published",
        periodStatus: "published",
        periodState: "published",
      },
    ],
    ["archived", { archived: true, periodState: "archived" }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("does not delete a %s report", async (_label, data) => {
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        ...data,
        ...("status" in data
          ? {
              publishedAt: new Date("2026-04-13T15:00:00.000Z"),
              publishedSnapshot: publishedSnapshot({
                publishedAt: new Date("2026-04-13T15:00:00.000Z"),
              }),
            }
          : {}),
      },
    });

    await expect(repo.deleteReport(testData.report.id)).rejects.toBeInstanceOf(AdminAccessError);
    await expect(
      prisma.report.findUnique({ where: { id: testData.report.id } }),
    ).resolves.not.toBeNull();
  });

  it("rejects deletion when publication wins before the guarded transaction", async () => {
    const gate = createPauseGate();
    const pausedRepo = new AdminPrismaRepository(
      pauseBeforeTransaction(prisma, gate.pause) as never,
    );
    const deletion = pausedRepo.deleteReport(testData.report.id);
    await gate.paused;

    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        status: "published",
        periodStatus: "published",
        periodState: "published",
        publishedAt: new Date("2026-04-13T15:00:00.000Z"),
        publishedSnapshot: publishedSnapshot({
          publishedAt: new Date("2026-04-13T15:00:00.000Z"),
        }),
      },
    });
    gate.release();

    await expect(deletion).rejects.toBeInstanceOf(AdminAccessError);
    await expect(
      prisma.report.findUnique({ where: { id: testData.report.id } }),
    ).resolves.not.toBeNull();
  });

  it.each([
    [
      "publication",
      {
        status: "published" as const,
        periodStatus: "published" as const,
        periodState: "published" as const,
        publishedAt: new Date("2026-08-07T15:00:00.000Z"),
        expectedArchived: false,
      },
    ],
    [
      "archive",
      {
        archived: true,
        periodState: "archived" as const,
        expectedArchived: true,
      },
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("rejects a manual envelope edit when %s wins the race", async (_label, data) => {
    const gate = createPauseGate();
    const pausedPrisma = pauseBeforeTransaction(prisma, gate.pause);
    const service = new PeriodAdminService(
      new AdminPrismaRepository(pausedPrisma as never),
      createNullLogger(),
    );
    const originalEnd = testData.report.periodEnd;
    const update = service.updatePeriodManual({
      reportId: testData.report.id,
      periodEnd: new Date("2026-08-16T23:59:59.999Z"),
    });
    await gate.paused;

    const { expectedArchived, ...lifecycleData } = data;
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        ...lifecycleData,
        ...("status" in lifecycleData
          ? {
              publishedSnapshot: publishedSnapshot({
                publishedAt: lifecycleData.publishedAt,
              }),
            }
          : {}),
      },
    });
    gate.release();

    await expect(update).rejects.toBeInstanceOf(AdminPeriodStaleStateError);
    await expect(
      prisma.report.findUnique({
        where: { id: testData.report.id },
        select: { periodEnd: true, periodState: true, archived: true },
      }),
    ).resolves.toMatchObject({
      periodEnd: originalEnd,
      periodState: data.periodState,
      archived: expectedArchived,
    });
  });

  it.each([
    ["deadline", { deadline: new Date("2026-04-13") }, { deadline: new Date("2026-04-12") }],
    ["weekLabel", { weekLabel: "Stale label" }, { weekLabel: "Committed label" }],
    [
      "companion range boundary",
      { periodStart: new Date("2026-04-09") },
      { periodEnd: new Date("2026-04-08") },
    ],
  ] as const)(
    "rejects a stale manual %s edit without overwriting the winner",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    async (_label, stalePatch, winningPatch) => {
      const gate = createPauseGate();
      const service = new PeriodAdminService(
        new AdminPrismaRepository(pauseBeforeTransaction(prisma, gate.pause) as never),
        createNullLogger(),
      );
      const update = service.updatePeriodManual({
        reportId: testData.report.id,
        ...stalePatch,
      });
      await gate.paused;
      try {
        await new PeriodAdminService(repo, createNullLogger()).updatePeriodManual({
          reportId: testData.report.id,
          ...winningPatch,
        });
      } finally {
        gate.release();
      }
      await expect(update).rejects.toBeInstanceOf(AdminPeriodStaleStateError);
      await expect(repo.readPeriodById(testData.report.id)).resolves.toMatchObject({
        periodStart: testData.report.periodStart,
        periodEnd: testData.report.periodEnd,
        deadline: testData.report.deadline,
        weekLabel: testData.report.weekLabel,
        ...winningPatch,
      });
    },
  );

  it("preserves independent manual deadline and label edits with an accurate audit diff", async () => {
    const gate = createPauseGate();
    const service = new PeriodAdminService(
      new AdminPrismaRepository(pauseBeforeTransaction(prisma, gate.pause) as never),
      createNullLogger(),
    );
    const deadline = new Date("2026-04-12");
    const update = service.updatePeriodManual({
      reportId: testData.report.id,
      deadline,
    });
    await gate.paused;
    try {
      await new PeriodAdminService(repo, createNullLogger()).updatePeriodManual({
        reportId: testData.report.id,
        weekLabel: "Independent label",
      });
    } finally {
      gate.release();
    }
    await expect(update).resolves.toMatchObject({
      result: { deadline, weekLabel: "Independent label" },
      diff: { deadline: { from: testData.report.deadline, to: deadline } },
    });
    await expect(repo.readPeriodById(testData.report.id)).resolves.toMatchObject({
      deadline,
      weekLabel: "Independent label",
    });
  });

  it("allows a weekLabel-only edit after publication", async () => {
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        status: "published",
        periodStatus: "published",
        periodState: "published",
        publishedAt: new Date("2026-08-07T15:00:00.000Z"),
        publishedSnapshot: publishedSnapshot({
          publishedAt: new Date("2026-08-07T15:00:00.000Z"),
        }),
      },
    });

    await expect(
      repo.updatePeriodManual({
        reportId: testData.report.id,
        expectedPeriodState: "published",
        expectedEnvelope: testData.report,
        data: { weekLabel: "Published label" },
      }),
    ).resolves.toMatchObject({
      weekLabel: "Published label",
      periodState: "published",
    });
  });

  it("allows at most one winner when two deletes race", async () => {
    const results = await Promise.allSettled([
      repo.deleteReport(testData.report.id),
      repo.deleteReport(testData.report.id),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    expect(rejected?.reason).toBeInstanceOf(AdminPeriodNotFoundError);
  });

  it("keeps report deletion ordered after policy-first reminder recovery", async () => {
    let releaseRestore!: () => void;
    const restoreMayFinish = new Promise<void>((resolve) => {
      releaseRestore = resolve;
    });

    // Model the restore side of the interleaving: it holds every policy and
    // then the report while the delete transaction is attempting to start.
    const restore = prisma.$transaction(async (tx) => {
      await lockAllReminderPolicies(tx);
      await tx.$queryRaw`SELECT "id" FROM "Report" WHERE "id" = ${testData.report.id} FOR UPDATE`;
      await restoreMayFinish;
    });

    // Let the first transaction acquire both locks before starting the
    // opposite operation. With the canonical policy-first boundary, release
    // always lets both transactions complete; the old report-first delete
    // could deadlock against the restore's policy -> report sequence.
    await new Promise<void>((resolve) => setImmediate(resolve));
    const deletion = repo.deleteReport(testData.report.id);
    await new Promise<void>((resolve) => setImmediate(resolve));
    releaseRestore();

    await expect(restore).resolves.toBeUndefined();
    await expect(deletion).resolves.toBeUndefined();
    await expect(
      prisma.report.findUnique({ where: { id: testData.report.id } }),
    ).resolves.toBeNull();
  });
});
