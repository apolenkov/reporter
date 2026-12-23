import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
  TEST_IDS,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { applySaveSection } from "../../report-sections/test-seams/index.js";
import { CarryOverConflictError } from "../carry-over-2/carry-over.service";
import { CarryOverPrismaRepository } from "./carry-over.prisma-repository";

const LOCK_WAIT_POLL_MS = 25;
const LOCK_WAIT_TIMEOUT_MS = 10_000;

async function waitForCarryOverLock(prisma: ReturnType<typeof createTestPrisma>): Promise<void> {
  const deadline = Date.now() + LOCK_WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const waiting = await prisma.$queryRaw<{ pid: number }[]>`
      SELECT activity.pid
      FROM pg_stat_activity AS activity
      JOIN pg_locks AS lock
        ON lock.pid = activity.pid AND NOT lock.granted
      WHERE activity.datname = current_database()
        AND activity.pid <> pg_backend_pid()
        AND activity.query LIKE '%FROM "Report"%'
        AND activity.query LIKE '%FOR UPDATE%'`;
    if (waiting.length > 0) return;
    await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_POLL_MS));
  }
  throw new Error(
    `Timed out after ${String(LOCK_WAIT_TIMEOUT_MS)}ms waiting for carry-over to block on the submitted report lock`,
  );
}

async function captureLockWaitFailure(
  prisma: ReturnType<typeof createTestPrisma>,
): Promise<Error | undefined> {
  let waitFailure: Error | undefined;
  try {
    await waitForCarryOverLock(prisma);
  } catch (error) {
    waitFailure =
      error instanceof Error
        ? error
        : new Error("Carry-over lock wait failed without an Error object");
  }
  return waitFailure;
}

describe("CarryOverPrismaRepository (integration) — multi-lead fan-out & races", () => {
  const prisma = createTestPrisma();
  let repo: CarryOverPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeAll(() => {
    repo = new CarryOverPrismaRepository(prisma as never);
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    try {
      await cleanDatabase();
    } finally {
      await disconnectTestPrisma();
    }
  });

  it("aborts without writing when the target period stopped being editable before the write", async () => {
    // The target is archived — no longer editable. The service's
    // pre-transaction check is bypassed here (repo called directly), so this
    // exercises the in-transaction re-check that closes the TOCTOU window.
    const targetReport = await prisma.report.create({
      data: {
        id: TEST_IDS.targetReport,
        periodStart: new Date("2026-04-14"),
        periodEnd: new Date("2026-04-20"),
        deadline: new Date("2026-04-18"),
        status: "draft",
        periodState: "archived",
        periodStatus: "open",
        archived: true,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      },
    });
    const targetSection = await prisma.reportSection.create({
      data: {
        reportId: targetReport.id,
        authorId: testData.lead.id,
        status: "draft",
      },
    });

    const execution = {
      id: crypto.randomUUID(),
      sourceReportId: testData.report.id,
      targetReportId: targetReport.id,
      dedupeKey: `${testData.report.id}:${targetReport.id}`,
      status: "completed" as const,
      startedAt: new Date(),
      completedAt: new Date(),
      carriedItemCount: 1,
      carriedDecisionCount: 0,
    };
    const records = [
      {
        id: crypto.randomUUID(),
        sourceReportId: testData.report.id,
        targetReportId: targetReport.id,
        sourceItemId: crypto.randomUUID(),
        targetItemId: crypto.randomUUID(),
        sourceDecisionId: null,
        targetDecisionId: null,
        status: "completed" as const,
        carriedAt: new Date(),
      },
    ];
    // A carriable item in the read model proves the abort rolls back the
    // section-row writes too, not just the execution insert.
    const targetSectionReadModel = {
      reportSectionId: targetSection.id,
      reportId: targetReport.id,
      authorId: testData.lead.id,
      authorName: "Test Lead 1",
      authorRole: "lead" as const,
      version: 1,
      status: "draft" as const,
      submittedAt: null,
      late: false,
      projects: [],
      referencedProjects: [],
      items: [
        {
          id: crypto.randomUUID(),
          projectId: testData.project.id,
          type: "current" as const,
          text: "Would have been carried",
          tag: "feature",
          workflowStatus: "in_progress" as const,
          carriedOver: true,
          stageNames: ["Development"],
        },
      ],
      risks: [],
      decisions: [],
      priorities: [],
      activities: [],
      reviews: [],
    };

    await expect(repo.saveCarryOver(execution, records, [targetSectionReadModel])).rejects.toThrow(
      CarryOverConflictError,
    );

    // Nothing was written: no execution, no record, no carried item/decision.
    expect(await prisma.carryOverExecution.count()).toBe(0);
    expect(await prisma.carryOverRecord.count()).toBe(0);
    expect(
      await prisma.item.count({
        where: { reportSectionId: targetSection.id },
      }),
    ).toBe(0);
    expect(
      await prisma.decision.count({
        where: { reportSectionId: targetSection.id },
      }),
    ).toBe(0);
  });

  it("rejects a submitted target re-read inside the transaction before any carry rows", async () => {
    const targetReport = await prisma.report.create({
      data: {
        id: TEST_IDS.targetReport,
        periodStart: new Date("2026-04-14"),
        periodEnd: new Date("2026-04-20"),
        deadline: new Date("2026-04-18"),
        status: "draft",
      },
    });
    const targetSection = await prisma.reportSection.create({
      data: {
        reportId: targetReport.id,
        authorId: testData.lead.id,
        status: "draft",
      },
    });
    const staleTarget = (await repo.getTargetSections(targetReport.id))[0];
    if (!staleTarget) throw new Error("target section read model missing");

    await prisma.reportSection.update({
      where: { id: targetSection.id },
      data: { status: "submitted", submittedAt: new Date() },
    });

    const execution = {
      id: crypto.randomUUID(),
      sourceReportId: testData.report.id,
      targetReportId: targetReport.id,
      dedupeKey: `${testData.report.id}:${targetReport.id}`,
      status: "completed" as const,
      startedAt: new Date(),
      completedAt: new Date(),
      carriedItemCount: 1,
      carriedDecisionCount: 0,
    };
    const carriedItemId = crypto.randomUUID();
    const records = [
      {
        id: crypto.randomUUID(),
        sourceReportId: testData.report.id,
        targetReportId: targetReport.id,
        sourceItemId: crypto.randomUUID(),
        targetItemId: carriedItemId,
        sourceDecisionId: null,
        targetDecisionId: null,
        status: "completed" as const,
        carriedAt: new Date(),
      },
    ];
    const plannedTarget = {
      ...staleTarget,
      items: [
        ...staleTarget.items,
        {
          id: carriedItemId,
          stableId: crypto.randomUUID(),
          projectId: testData.project.id,
          type: "current" as const,
          text: "Must not be inserted",
          tag: "feature",
          workflowStatus: "in_progress" as const,
          carriedOver: true,
          stageNames: ["Development"],
        },
      ],
    };

    await expect(repo.saveCarryOver(execution, records, [plannedTarget])).rejects.toThrow(
      CarryOverConflictError,
    );

    expect(await prisma.carryOverExecution.count()).toBe(0);
    expect(await prisma.carryOverRecord.count()).toBe(0);
    expect(await prisma.item.count({ where: { reportSectionId: targetSection.id } })).toBe(0);
  });

  it("wins the submit-vs-carry-over race without a partial carry execution", async () => {
    const targetReport = await prisma.report.create({
      data: {
        id: TEST_IDS.targetReport,
        periodStart: new Date("2026-04-14"),
        periodEnd: new Date("2026-04-20"),
        deadline: new Date("2026-04-18"),
        status: "draft",
      },
    });
    const targetSection = await prisma.reportSection.create({
      data: {
        reportId: targetReport.id,
        authorId: testData.lead.id,
        status: "draft",
      },
    });
    const targetRead = (await repo.getTargetSections(targetReport.id))[0];
    if (!targetRead) throw new Error("target section read model missing");

    const carriedItemId = crypto.randomUUID();
    const plannedTarget = {
      ...targetRead,
      items: [
        {
          id: carriedItemId,
          stableId: crypto.randomUUID(),
          projectId: testData.project.id,
          type: "current" as const,
          text: "Must not be inserted",
          tag: "feature",
          workflowStatus: "in_progress" as const,
          carriedOver: true,
          stageNames: ["Development"],
        },
      ],
    };
    const execution = {
      id: crypto.randomUUID(),
      sourceReportId: testData.report.id,
      targetReportId: targetReport.id,
      dedupeKey: `${testData.report.id}:${targetReport.id}`,
      status: "completed" as const,
      startedAt: new Date(),
      completedAt: new Date(),
      carriedItemCount: 1,
      carriedDecisionCount: 0,
    };
    const records = [
      {
        id: crypto.randomUUID(),
        sourceReportId: testData.report.id,
        targetReportId: targetReport.id,
        sourceItemId: crypto.randomUUID(),
        targetItemId: carriedItemId,
        sourceDecisionId: null,
        targetDecisionId: null,
        status: "completed" as const,
        carriedAt: new Date(),
      },
    ];
    const submitted = {
      ...targetRead,
      status: "submitted" as const,
      submittedAt: new Date(),
    };
    let releaseSubmit: (() => void) | undefined;
    let signalSubmitReady: (() => void) | undefined;
    const submitReady = new Promise<void>((resolve) => {
      signalSubmitReady = resolve;
    });
    const holdSubmit = new Promise<void>((resolve) => {
      releaseSubmit = resolve;
    });

    // Use the same repository transaction owner as a real submit, then hold
    // its report lock long enough to start carry-over behind it. Carry-over
    // must re-read the now-submitted section after the lock is released.
    const submit = prisma.$transaction(async (tx) => {
      await applySaveSection(tx, submitted, { expectedVersion: targetRead.version });
      signalSubmitReady?.();
      await holdSubmit;
    });
    await submitReady;
    const carry = repo.saveCarryOver(execution, records, [plannedTarget]);
    const waitFailure = await captureLockWaitFailure(prisma);
    releaseSubmit?.();

    const [submitResult, carryResult] = await Promise.allSettled([submit, carry]);
    if (waitFailure !== undefined) throw waitFailure;
    expect(submitResult.status).toBe("fulfilled");
    expect(carryResult.status).toBe("rejected");
    if (carryResult.status === "fulfilled") {
      throw new Error("carry-over unexpectedly committed after submit");
    }
    expect(carryResult.reason).toBeInstanceOf(CarryOverConflictError);
    expect(
      await prisma.reportSection.findUnique({
        where: { id: targetSection.id },
      }),
    ).toMatchObject({
      status: "submitted",
      version: 2,
    });
    expect(await prisma.carryOverExecution.count()).toBe(0);
    expect(await prisma.carryOverRecord.count()).toBe(0);
    expect(await prisma.item.count({ where: { reportSectionId: targetSection.id } })).toBe(0);
  });
});
