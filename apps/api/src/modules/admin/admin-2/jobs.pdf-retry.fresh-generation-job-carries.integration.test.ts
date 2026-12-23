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
import { JobsService } from "../jobs/jobs.service";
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
} from "./jobs.pdf-retry.integration.fixtures.js";

assertSafeRedisMutation();

describe("JobsService — pdf-export generation retry (Postgres + BullMQ integration)", () => {
  const prisma = createTestPrisma();

  let testData: Awaited<ReturnType<typeof seedTestData>>;
  let queue: Queue<unknown, unknown>;
  let queueEvents: QueueEvents;
  let worker: Worker<unknown, unknown>;
  let processBehavior: (job: PdfJob) => Promise<unknown>;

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

  it("the fresh generation job carries the durable row's identity, not a poisoned payload's", async () => {
    const jobId = TEST_IDS.pdfJob1;
    await durableFailedExport(jobId);
    const before = await exportRow(jobId);

    // A tampered retained payload can claim any reportId/requestedBy — the
    // retry binds only the caller-selected generation, and the fresh
    // dispatch is built from the durable row.
    const g1 = expectDefined(await queue.getJob(queueJobId(jobId, 1)));
    await g1.updateData({
      jobId,
      reportId: randomUUID(),
      requestedBy: randomUUID(),
      generation: 1,
      locale: "en",
    });
    await worker.pause();

    await expect(
      jobsService.retryFailed({
        queue: QUEUE_NAME,
        jobId: queueJobId(jobId, 1),
      }),
    ).resolves.toEqual({ retried: true, jobId: queueJobId(jobId, 1) });

    const g2 = expectDefined(await queue.getJob(queueJobId(jobId, 2)));
    expect(g2.data).toMatchObject({
      jobId,
      reportId: testData.report.id,
      requestedBy: testData.head.id,
      generation: 2,
      locale: "ru",
    });
    const after = await exportRow(jobId);
    expect(after.status).toBe("pending");
    expect(after.generation).toBe(2);
    expect(publicationProjection(after)).toEqual(publicationProjection(before));
  });
});
