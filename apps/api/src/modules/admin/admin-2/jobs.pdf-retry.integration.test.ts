import { randomUUID } from "node:crypto";

import { publishedReportSnapshotSchema, QUEUE_NAMES, type QueueName } from "@weeklyreport/shared";
import { Queue, QueueEvents, UnrecoverableError, Worker } from "bullmq";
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
import { JobsService } from "../jobs/jobs.service";
import {
  assertSafeRedisMutation,
  barrier,
  FIRST_ATTEMPT_ERROR,
  PDF_EXPORT_ENV,
  type PdfJob,
  QUEUE_NAME,
  queueJobId,
  REDIS_ENV,
  RETRY_CHECKSUM,
  type RetrySeam,
  SCRIPT_NAME,
  SECOND_ATTEMPT_ERROR,
  WAIT_TIMEOUT_MS,
} from "./jobs.pdf-retry.integration.fixtures.js";

assertSafeRedisMutation();

async function waitForCondition(check: () => void): Promise<void> {
  await vi.waitFor(check, { timeout: WAIT_TIMEOUT_MS });
}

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
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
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

  const completeWithArtifact =
    (jobId: string) => (): Promise<{ artifactUrl: string; checksum: string }> =>
      Promise.resolve({
        artifactUrl: `/pdfs/${jobId}.pdf`,
        checksum: RETRY_CHECKSUM,
      });

  async function exportRow(jobId: string) {
    return expectDefined(await prisma.pdfExportJob.findUnique({ where: { id: jobId } }));
  }

  // The columns a retry must never rewrite: row identity, the persisted
  // request time, the report binding, requester, template, and the immutable
  // publication provenance (timestamp, snapshot body, owning groups).
  const publicationProjection = (row: Awaited<ReturnType<typeof exportRow>>) => ({
    id: row.id,
    createdAt: row.createdAt,
    reportId: row.reportId,
    requestedBy: row.requestedBy,
    locale: row.locale,
    templateVersion: row.templateVersion,
    publicationAt: row.publicationAt,
    publicationSnapshot: row.publicationSnapshot,
    publicationGroupIds: row.publicationGroupIds,
  });

  it("advances the failed row exactly one generation and completes through the fresh queue job", async () => {
    const jobId = TEST_IDS.pdfJob1;
    await durableFailedExport(jobId);
    const before = await exportRow(jobId);
    expect(before.publicationGroupIds).toEqual([TEST_IDS.group]);

    // Paused worker: the fresh generation job stays waiting so the case
    // measures the retry transition, not worker timing.
    await worker.pause();

    const result = await jobsService.retryFailed({
      queue: QUEUE_NAME,
      jobId: queueJobId(jobId, 1),
    });

    expect(result).toEqual({ retried: true, jobId: queueJobId(jobId, 1) });
    expect(retrySpy).toHaveBeenCalledWith({
      jobId,
      expectedGeneration: 1,
    });

    // The advance wrote a new pending row generation and enqueued only the
    // fresh `${jobId}-g2` job; the superseded g1 entry is removed from the
    // failed list and the job is never retried in place.
    const revived = await exportRow(jobId);
    expect(revived.status).toBe("pending");
    expect(revived.generation).toBe(2);
    expect(revived.filePath).toBeNull();
    expect(revived.checksum).toBeNull();
    expect(revived.error).toBeNull();
    expect(publicationProjection(revived)).toEqual(publicationProjection(before));

    await expect(queue.getJob(queueJobId(jobId, 1))).resolves.toBeUndefined();
    const g2 = expectDefined(await queue.getJob(queueJobId(jobId, 2)));
    expect(await g2.getState()).toBe("waiting");
    // The fresh attempt carries the durable row's identity plus its own
    // generation — it is a new queue entry, not a requeued stale one.
    expect(g2.data).toMatchObject({
      jobId,
      reportId: testData.report.id,
      requestedBy: testData.head.id,
      generation: 2,
      locale: "ru",
    });

    processBehavior = completeWithArtifact(jobId);
    await worker.resume();
    await expect(g2.waitUntilFinished(queueEvents, WAIT_TIMEOUT_MS)).resolves.toMatchObject({
      checksum: RETRY_CHECKSUM,
    });
    await scheduler.runOnce();

    // One worker invocation failed g1; exactly one more ran for g2 — the
    // retry never re-executes the retained generation.
    expect(processCalls).toBe(2);

    const after = await exportRow(jobId);
    expect(after).toMatchObject({
      status: "completed",
      generation: 2,
      filePath: `/pdfs/${jobId}.pdf`,
      checksum: RETRY_CHECKSUM,
      error: null,
    });
    expect(publicationProjection(after)).toEqual(publicationProjection(before));

    // Re-running terminal reconciliation writes nothing: the completed row
    // is not "pending", so the entire row — updatedAt included — is identical.
    await scheduler.runOnce();
    expect(await exportRow(jobId)).toEqual(after);
  });

  it("settles two concurrent retries on the same retained entry into exactly one advance", async () => {
    const jobId = TEST_IDS.pdfJob1;
    await durableFailedExport(jobId);
    await worker.pause();

    // The first request's enqueue — issued inside the export row lock —
    // blocks on a barrier, so the second request is issued while the first
    // demonstrably holds the transition.
    const hold = barrier();
    let armed = true;
    const realEnqueue = enqueuer.enqueue;
    vi.spyOn(enqueuer, "enqueue").mockImplementation(async (input, context) => {
      if (!armed) {
        return realEnqueue(input, context);
      }
      armed = false;
      hold.signal();
      await hold.gate;
      return realEnqueue(input, context);
    });

    const firstPromise = jobsService.retryFailed({
      queue: QUEUE_NAME,
      jobId: queueJobId(jobId, 1),
    });
    let secondPromise: ReturnType<JobsService["retryFailed"]> | undefined;
    try {
      // Bounded entry check: a timeout rejects here — it never releases the
      // gate as if the intended ordering had happened.
      await waitForCondition(() => {
        expect(hold.isEntered()).toBe(true);
      });
      secondPromise = jobsService.retryFailed({
        queue: QUEUE_NAME,
        jobId: queueJobId(jobId, 1),
      });
    } finally {
      hold.release();
      if (secondPromise === undefined) {
        // The entry check failed mid-flight: still observe the first
        // request's outcome so it cannot surface as an unhandled rejection.
        await Promise.allSettled([firstPromise]);
      }
    }
    const [firstResult, secondResult] = await Promise.all([
      firstPromise,
      expectDefined(secondPromise),
    ]);

    // Exactly one request advances the row. The loser blocks on the winner's
    // dispatch lock, then reads the committed pending(g2) row: the seam
    // reports already-advanced for the stale expectedGeneration and the
    // service maps that idempotent repeat to retried:true — the retained g1
    // entry never produces a second g2 dispatch.
    expect(firstResult).toEqual({
      retried: true,
      jobId: queueJobId(jobId, 1),
    });
    expect(secondResult).toEqual({
      retried: true,
      jobId: queueJobId(jobId, 1),
    });
    expect(retrySpy).toHaveBeenCalledTimes(2);
    expect(await exportRow(jobId)).toMatchObject({
      status: "pending",
      generation: 2,
    });
    expect(await expectDefined(await queue.getJob(queueJobId(jobId, 2))).getState()).toBe(
      "waiting",
    );
    await expect(queue.getJob(queueJobId(jobId, 3))).resolves.toBeUndefined();
  });

  it("a retained g1 entry cannot advance a row already failed at g2", async () => {
    const jobId = TEST_IDS.pdfJob1;
    await durableFailedExport(jobId);

    // Advance to g2, then fail that attempt as well: Redis now retains two
    // failed entries — `${jobId}-g1` and `${jobId}-g2` — while the row is
    // failed(2). The fresh g2 job still carries the production 3-attempt /
    // 5s+10s exponential backoff policy; UnrecoverableError is the
    // worker-side terminal-failure signal that settles it on the first run,
    // so the wait below never rides the backoff schedule.
    processBehavior = () => Promise.reject(new UnrecoverableError(SECOND_ATTEMPT_ERROR));
    await expect(
      jobsService.retryFailed({
        queue: QUEUE_NAME,
        jobId: queueJobId(jobId, 1),
      }),
    ).resolves.toEqual({ retried: true, jobId: queueJobId(jobId, 1) });
    await expect(
      expectDefined(await queue.getJob(queueJobId(jobId, 2))).waitUntilFinished(
        queueEvents,
        WAIT_TIMEOUT_MS,
      ),
    ).rejects.toThrow(SECOND_ATTEMPT_ERROR);
    await scheduler.runOnce();
    const failedAtG2 = await exportRow(jobId);
    expect(failedAtG2).toMatchObject({
      status: "failed",
      generation: 2,
      error: SECOND_ATTEMPT_ERROR,
    });

    // The superseded generation-1 entry was removed when g2 was dispatched,
    // so retrying its identity finds no queue entry — no write, no g3
    // dispatch. The locked-transition guard for a stale entry is covered by
    // the jobs.service unit tests.
    await expect(queue.getJob(queueJobId(jobId, 1))).resolves.toBeUndefined();
    await expect(
      jobsService.retryFailed({
        queue: QUEUE_NAME,
        jobId: queueJobId(jobId, 1),
      }),
    ).resolves.toEqual({ retried: false, jobId: queueJobId(jobId, 1) });
    expect(await exportRow(jobId)).toEqual(failedAtG2);
    await expect(queue.getJob(queueJobId(jobId, 3))).resolves.toBeUndefined();

    // The current generation's retained entry is the eligible one.
    await worker.pause();
    await expect(
      jobsService.retryFailed({
        queue: QUEUE_NAME,
        jobId: queueJobId(jobId, 2),
      }),
    ).resolves.toEqual({ retried: true, jobId: queueJobId(jobId, 2) });
    expect(await exportRow(jobId)).toMatchObject({
      status: "pending",
      generation: 3,
    });
    expect(await expectDefined(await queue.getJob(queueJobId(jobId, 3))).getState()).toBe(
      "waiting",
    );
  });
});
