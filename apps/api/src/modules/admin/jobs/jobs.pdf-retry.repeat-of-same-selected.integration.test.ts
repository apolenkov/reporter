import { randomUUID } from "node:crypto";

import { publishedReportSnapshotSchema, QUEUE_NAMES, type QueueName } from "@weeklyreport/shared";
import { Queue, QueueEvents, Worker } from "bullmq";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listPdfRecoveryPage } from "../../../bootstrap/auto-carry-over/jobs-service.js";
import { AdminBullmqJobsQueue } from "../../../infrastructure/bullmq/admin-jobs-queue.adapter.js";
import { getBullMQOptions } from "../../../infrastructure/bullmq/bullmq-options";
import { PdfExportReconciliationScheduler } from "../../../infrastructure/bullmq/email-reminder/pdf-export-reconciliation.scheduler.js";
import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { createNullLogger } from "../../../lib/logger/logger";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { NOOP_PDF_EXPORT_TELEMETRY } from "../../../test-utils/pdf-export.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  seedTestData,
  TEST_IDS,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { PdfExportPrismaRepository } from "../../pdf-export/pdf-export/pdf-export.prisma-repository";
import { PdfExportService } from "../../pdf-export/pdf-export-2/pdf-export.service";
import { PdfExportBullmqEnqueuer } from "../../pdf-export/pdf-export-bullmq-enqueuer.adapter.js";
import {
  assertSafeRedisMutation,
  FIRST_ATTEMPT_ERROR,
  PDF_EXPORT_ENV,
  type PdfJob,
  QUEUE_NAME,
  queueJobId,
  REDIS_ENV,
  type RetrySeam,
  SCRIPT_NAME,
  WAIT_TIMEOUT_MS,
} from "../admin-2/jobs.pdf-retry.integration.fixtures.js";
import { JobsService } from "./jobs.service";

assertSafeRedisMutation();

describe("JobsService — pdf-export generation retry (Postgres + BullMQ integration)", () => {
  const prisma = createTestPrisma();

  let testData: Awaited<ReturnType<typeof seedTestData>>;
  let queue: Queue<unknown, unknown>;
  let queueEvents: QueueEvents;
  let worker: Worker<unknown, unknown>;
  let processBehavior: (job: PdfJob) => Promise<unknown>;
  let processCalls: number;

  let repo: PdfExportPrismaRepository;
  let enqueuer: PdfExportBullmqEnqueuer;
  let pdfService: PdfExportService;
  let scheduler: PdfExportReconciliationScheduler;
  let jobsService: JobsService;
  let retrySpy: ReturnType<typeof vi.fn<RetrySeam>>;

  // Only resources actually constructed land here, so a partially failed
  // beforeEach still leaves cleanup closing exactly what exists.
  let allocated: {
    queue?: Queue<unknown, unknown>;
    queueEvents?: QueueEvents;
    worker?: Worker<unknown, unknown>;
  };

  beforeEach(async () => {
    allocated = {};
    assertSafeRedisMutation();
    await cleanDatabase();
    testData = await seedTestData(prisma);
    processBehavior = () => Promise.reject(new Error(FIRST_ATTEMPT_ERROR));
    processCalls = 0;

    const options = {
      ...getBullMQOptions(REDIS_ENV),
      // Each case owns a unique BullMQ prefix, so obliterate touches only
      // keys this test created on its assigned Redis DB.
      prefix: `test-pdf-retry-${randomUUID()}`,
    };
    queue = new Queue<unknown, unknown>(QUEUE_NAME, options);
    allocated.queue = queue;
    queueEvents = new QueueEvents(QUEUE_NAME, options);
    allocated.queueEvents = queueEvents;
    worker = new Worker<unknown, unknown>(
      QUEUE_NAME,
      (job) => {
        processCalls += 1;
        return processBehavior(job);
      },
      options,
    );
    allocated.worker = worker;

    await queueEvents.waitUntilReady();
    await worker.waitUntilReady();

    repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);
    enqueuer = new PdfExportBullmqEnqueuer(queue);
    pdfService = new PdfExportService(
      repo,
      createNullLogger(),
      enqueuer,
      NOOP_PDF_EXPORT_TELEMETRY,
      PDF_EXPORT_ENV,
    );
    const queueRegistry = {
      get: (name: QueueName): Queue => {
        if (name !== QUEUE_NAME) {
          throw new Error(`No test queue for '${name}'`);
        }
        return queue;
      },
    };
    scheduler = new PdfExportReconciliationScheduler(pdfService, queueRegistry);
    jobsService = jobsServiceOver(queue);
  });

  afterEach(async () => {
    const errors: unknown[] = [];
    const collect = async (step: () => Promise<unknown> | undefined): Promise<void> => {
      try {
        await step();
      } catch (error) {
        errors.push(error);
      }
    };
    const owned = allocated;
    allocated = {};
    await collect(() => owned.worker?.close());
    // Obliterate is the one destructive Redis call — the disposable-target
    // and Redis-DB guards must hold immediately before it, not just at setup.
    await collect(async () => {
      if (owned.queue) {
        assertSafeRedisMutation();
        await owned.queue.obliterate({ force: true });
      }
    });
    await collect(() => owned.queueEvents?.close());
    await collect(() => owned.queue?.close());
    await collect(cleanDatabase);
    if (errors.length > 0) {
      throw new AggregateError(errors, `${SCRIPT_NAME} cleanup failed`);
    }
  });

  afterAll(async () => {
    try {
      await cleanDatabase();
    } finally {
      await disconnectTestPrisma();
    }
  });

  function jobsServiceOver(target: Queue): JobsService {
    retrySpy = vi.fn<RetrySeam>((input) => pdfService.retryExportGeneration(input));
    return new JobsService(
      {
        names: QUEUE_NAMES,
        get: (name) => {
          if (name !== QUEUE_NAME) {
            throw new Error(`No test queue for '${name}'`);
          }
          return new AdminBullmqJobsQueue(name, target);
        },
      },
      {
        reminderExecutionExists: () =>
          Promise.reject(new Error("reminder retry is not exercised by this suite")),
        retryPdfExportGeneration: retrySpy,
        // The exact DB-backed page query the bootstrap wires.
        listPdfRecoveryJobs: (page) => listPdfRecoveryPage(prisma, page),
        getOrganizationTimeZone: () => Promise.resolve("Europe/Moscow"),
      },
      createNullLogger(),
    );
  }

  async function createDurableExport(jobId: string, generation = 1): Promise<void> {
    await repo.createExportJob(
      {
        jobId,
        reportId: testData.report.id,
        status: "queued",
        generation,
        requestedAt: new Date(),
        completedAt: null,
        checksum: null,
        templateVersion: "phase-2-pdf-v1",
        artifactUrl: null,
      },
      {
        requestedBy: testData.head.id,
        publicationSnapshot: publishedReportSnapshotSchema.parse(
          publishedSnapshotFixture({
            reportId: testData.report.id,
            periodStart: testData.report.periodStart,
            periodEnd: testData.report.periodEnd,
            deadline: testData.report.deadline,
            publishedAt: testData.report.publishedAt ?? new Date(),
            sectionOwners: [
              {
                reportSectionId: testData.section.id,
                authorId: testData.lead.id,
                authorName: testData.lead.name,
                groupId: TEST_IDS.group,
                groupName: "Test Group",
              },
            ],
          }),
        ),
      },
    );
  }

  // One controlled attempt at a generation: the worker throws, BullMQ marks
  // the `${jobId}-g${generation}` job failed, and waitUntilFinished settles it
  // deterministically.
  async function enqueueFailedExport(
    payload: {
      jobId: string;
      reportId: string;
      requestedBy: string;
      generation: number;
    },
    queueId = queueJobId(payload.jobId, payload.generation),
  ): Promise<PdfJob> {
    const job = await queue.add("generate", payload, {
      jobId: queueId,
      attempts: 1,
    });
    await expect(job.waitUntilFinished(queueEvents, WAIT_TIMEOUT_MS)).rejects.toThrow(
      FIRST_ATTEMPT_ERROR,
    );
    return job;
  }

  // The full precondition the admin retry acts on: a durable failed row at
  // generation g that real reconciliation wrote from the real failed
  // generation-scoped queue job.
  async function durableFailedExport(jobId: string, generation = 1): Promise<PdfJob> {
    await createDurableExport(jobId, generation);
    const job = await enqueueFailedExport({
      jobId,
      reportId: testData.report.id,
      requestedBy: testData.head.id,
      generation,
    });
    await scheduler.runOnce();
    const row = await exportRow(jobId);
    expect(row.status).toBe("failed");
    expect(row.generation).toBe(generation);
    expect(row.error).toBe(FIRST_ATTEMPT_ERROR);
    return job;
  }

  async function exportRow(jobId: string) {
    return expectDefined(await prisma.pdfExportJob.findUnique({ where: { id: jobId } }));
  }

  it("a repeat of the same selected generation is an idempotent no-op", async () => {
    const jobId = TEST_IDS.pdfJob1;
    await durableFailedExport(jobId);
    await worker.pause();

    await expect(
      jobsService.retryFailed({
        queue: QUEUE_NAME,
        jobId: queueJobId(jobId, 1),
      }),
    ).resolves.toEqual({ retried: true, jobId: queueJobId(jobId, 1) });

    // The superseded g1 entry is gone, so a repeated UI request is the
    // structured no-op for a pruned job and dispatches nothing.
    await expect(
      jobsService.retryFailed({
        queue: QUEUE_NAME,
        jobId: queueJobId(jobId, 1),
      }),
    ).resolves.toEqual({ retried: false, jobId: queueJobId(jobId, 1) });

    const row = await exportRow(jobId);
    expect(row).toMatchObject({ status: "pending", generation: 2 });
    // Still exactly one fresh dispatch — the repeat added nothing.
    await expect(queue.getJob(queueJobId(jobId, 3))).resolves.toBeUndefined();
    expect(await expectDefined(await queue.getJob(queueJobId(jobId, 2))).getState()).toBe(
      "waiting",
    );
  });

  it("lists and retries quarantined exports with no Redis job at all", async () => {
    const jobId = TEST_IDS.pdfJob1;
    // A pending(g1) row whose queue job never existed — the exact orphan
    // shape the scan quarantines.
    await createDurableExport(jobId, 1);
    await repo.runLockedExportJob(jobId, async (job, writes) => {
      await writes.markRecoveryRequired(expectDefined(job).generation);
    });
    await expect(queue.getJob(queueJobId(jobId, 1))).resolves.toBeUndefined();

    const listed = await jobsService.listPdfRecovery();
    expect(listed.jobs).toHaveLength(1);
    expect(listed.jobs[0]).toMatchObject({
      jobId,
      reportId: testData.report.id,
      generation: 1,
      requestedBy: testData.head.id,
      status: "recovery_required",
    });

    await worker.pause();
    const result = await jobsService.retryPdfRecovery({
      jobId,
      expectedGeneration: 1,
    });

    expect(result).toEqual({ jobId, outcome: "retried" });
    expect(retrySpy).toHaveBeenCalledWith({
      jobId,
      expectedGeneration: 1,
    });
    expect(await exportRow(jobId)).toMatchObject({
      status: "pending",
      generation: 2,
    });
    expect(await expectDefined(await queue.getJob(queueJobId(jobId, 2))).getState()).toBe(
      "waiting",
    );
    await expect(jobsService.listPdfRecovery()).resolves.toEqual({
      jobs: [],
      nextCursor: null,
      organizationTimeZone: "Europe/Moscow",
    });
  });

  it("pages recovery rows by createdAt then id and keeps the cursor stable after a retry", async () => {
    const ids = [TEST_IDS.pdfJob1, TEST_IDS.pdfJob2, randomUUID()];
    for (const id of ids) {
      await createDurableExport(id, 1);
      await repo.runLockedExportJob(id, async (job, writes) => {
        await writes.markRecoveryRequired(expectDefined(job).generation);
      });
    }
    // Equal createdAt forces the id tie-breaker on every boundary.
    await prisma.pdfExportJob.updateMany({
      where: { id: { in: ids } },
      data: { createdAt: new Date("2026-09-01T10:00:00.000Z") },
    });
    const ordered = [...ids].sort();

    const first = await jobsService.listPdfRecovery({ limit: 2 });
    expect(first.jobs.map((job) => job.jobId)).toEqual(ordered.slice(0, 2));
    const cursor = expectDefined(first.nextCursor ?? undefined);

    await worker.pause();
    await jobsService.retryPdfRecovery({
      jobId: expectDefined(ordered[0]),
      expectedGeneration: 1,
    });

    const second = await jobsService.listPdfRecovery({ cursor, limit: 2 });
    expect(second).toEqual({
      jobs: [expect.objectContaining({ jobId: ordered[2] })],
      nextCursor: null,
      organizationTimeZone: "Europe/Moscow",
    });
  });

  it("commits the generation advance even when the fresh enqueue fails", async () => {
    const jobId = TEST_IDS.pdfJob1;
    await durableFailedExport(jobId);

    // The queue add inside the dispatch leg rejects: the committed
    // pending(g2) row stays — it is exactly the orphan the scan quarantines
    // for the recovery surface. Nothing falls back to an in-place retry.
    vi.spyOn(enqueuer, "enqueue").mockRejectedValueOnce(new Error("redis add lost"));

    await expect(
      jobsService.retryFailed({
        queue: QUEUE_NAME,
        jobId: queueJobId(jobId, 1),
      }),
    ).rejects.toThrow("redis add lost");

    const row = await exportRow(jobId);
    expect(row).toMatchObject({
      status: "pending",
      generation: 2,
      filePath: null,
      checksum: null,
    });
    await expect(queue.getJob(queueJobId(jobId, 2))).resolves.toBeUndefined();
  });

  it("declines a retained entry whose payload jobId disagrees with its queue id", async () => {
    const jobId = TEST_IDS.pdfJob1;
    await createDurableExport(jobId);
    await repo.markExportFailed(jobId, 1, FIRST_ATTEMPT_ERROR);
    const before = await exportRow(jobId);
    const alienJobId = randomUUID();
    // The queue id claims `${jobId}-g1` while the payload names a different
    // durable jobId — the adapter-side binding rejects it before the seam.
    await enqueueFailedExport(
      {
        jobId: alienJobId,
        reportId: testData.report.id,
        requestedBy: testData.head.id,
        generation: 1,
      },
      queueJobId(jobId, 1),
    );

    const result = await jobsService.retryFailed({
      queue: QUEUE_NAME,
      jobId: queueJobId(jobId, 1),
    });
    expect(result).toEqual({
      retried: false,
      jobId: queueJobId(jobId, 1),
      reason: "PDF export payload identity is missing or mismatched.",
    });

    // No seam call, no durable write, no queue mutation.
    expect(retrySpy).not.toHaveBeenCalled();
    expect(await expectDefined(await queue.getJob(queueJobId(jobId, 1))).getState()).toBe("failed");
    expect(processCalls).toBe(1);
    expect(await exportRow(jobId)).toEqual(before);
    await expect(prisma.pdfExportJob.findUnique({ where: { id: alienJobId } })).resolves.toBeNull();
  });

  it("declines a legacy bare-id queue entry even when its payload is well-formed", async () => {
    const jobId = TEST_IDS.pdfJob1;
    await createDurableExport(jobId);
    await repo.markExportFailed(jobId, 1, FIRST_ATTEMPT_ERROR);
    const before = await exportRow(jobId);
    // Pre-protocol entries carry the bare durable id — they are inert
    // residue and must never drive a retry.
    await enqueueFailedExport(
      {
        jobId,
        reportId: testData.report.id,
        requestedBy: testData.head.id,
        generation: 1,
      },
      jobId,
    );

    const result = await jobsService.retryFailed({
      queue: QUEUE_NAME,
      jobId,
    });
    expect(result).toEqual({
      retried: false,
      jobId,
      reason: "PDF export payload identity is missing or mismatched.",
    });

    expect(retrySpy).not.toHaveBeenCalled();
    expect(await expectDefined(await queue.getJob(jobId)).getState()).toBe("failed");
    expect(await exportRow(jobId)).toEqual(before);
  });
});
