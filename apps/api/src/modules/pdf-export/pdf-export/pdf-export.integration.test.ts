import type { UserSession } from "@weeklyreport/shared";
import { publishedReportSnapshotSchema } from "@weeklyreport/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { createNullLogger } from "../../../lib/logger/logger.js";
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
import { PdfExportService } from "../pdf-export-2/pdf-export.service";
import type { PdfExportEnqueuer } from "./pdf-export.ports";
import { PdfExportPrismaRepository } from "./pdf-export.prisma-repository";

describe("PdfExportPrismaRepository (integration)", () => {
  const prisma = createTestPrisma();
  let repo: PdfExportPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeAll(() => {
    repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    await cleanDatabase();
  });

  it("createExportJob creates and returns job", async () => {
    const job = {
      jobId: TEST_IDS.pdfJob1,
      reportId: testData.report.id,
      status: "queued" as const,
      generation: 1,
      requestedAt: new Date(),
      completedAt: null,
      checksum: null,
      templateVersion: "phase-2-pdf-v1",
      artifactUrl: null,
    };

    const created = await repo.createExportJob(job, {
      requestedBy: testData.head.id,
      publicationSnapshot: publishedReportSnapshotSchema.parse(
        publishedSnapshotFixture({
          reportId: testData.report.id,
          periodStart: testData.report.periodStart,
          periodEnd: testData.report.periodEnd,
          deadline: testData.report.deadline,
          publishedAt: testData.report.publishedAt ?? new Date(),
        }),
      ),
    });

    expect(created.jobId).toBe(TEST_IDS.pdfJob1);
    expect(created.reportId).toBe(testData.report.id);
    expect(created.status).toBe("queued");

    const dbJob = await prisma.pdfExportJob.findUnique({
      where: { id: TEST_IDS.pdfJob1 },
    });
    expect(dbJob).not.toBeNull();
    expect(expectDefined(dbJob).status).toBe("pending"); // domain "queued" maps to DB "pending"
  });

  it("saveExportJob updates status and filePath", async () => {
    await repo.createExportJob(
      {
        jobId: TEST_IDS.pdfJob2,
        reportId: testData.report.id,
        status: "queued" as const,
        generation: 1,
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
          }),
        ),
      },
    );

    const completedChecksum = "sha256:deadbeef";
    const completedArtifactUrl = `/pdfs/${TEST_IDS.pdfJob2}.pdf`;
    const updated = await repo.saveExportJob({
      jobId: TEST_IDS.pdfJob2,
      reportId: testData.report.id,
      status: "completed" as const,
      generation: 1,
      requestedAt: new Date(),
      completedAt: new Date(),
      checksum: completedChecksum,
      templateVersion: "phase-2-pdf-v1",
      artifactUrl: completedArtifactUrl,
    });

    expect(updated.status).toBe("completed");
    expect(updated.artifactUrl).toBe(completedArtifactUrl);
    expect(updated.checksum).toBe(completedChecksum);

    const dbJob = await prisma.pdfExportJob.findUnique({
      where: { id: TEST_IDS.pdfJob2 },
    });
    expect(expectDefined(dbJob).status).toBe("completed");
    expect(expectDefined(dbJob).filePath).toBe(completedArtifactUrl);
    expect(expectDefined(dbJob).checksum).toBe(completedChecksum);

    // The checksum round-trips through a fresh read, not just the write path.
    const reread = await repo.getExportJob(TEST_IDS.pdfJob2);
    expect(expectDefined(reread).checksum).toBe(completedChecksum);
  });

  // These are the cases the unit fakes can only approximate: the real
  // SELECT … FOR UPDATE wait, the real rollback, and the real row contents.
  describe("runLockedExportJob (real row lock)", () => {
    async function createFailedExportJob(jobId: string): Promise<void> {
      await repo.createExportJob(
        {
          jobId,
          reportId: testData.report.id,
          status: "queued" as const,
          generation: 1,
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
            }),
          ),
        },
      );
      await repo.markExportFailed(jobId, 1, "terminal failure");
    }

    it("serializes a generation advance against another lock holder on the same row", async () => {
      await createFailedExportJob(TEST_IDS.pdfJob1);

      const events: string[] = [];
      await Promise.all([
        repo.runLockedExportJob(TEST_IDS.pdfJob1, async (job, writes) => {
          events.push(`first:saw:${job?.status ?? "missing"}:g${job?.generation ?? "-"}`);
          await writes.advanceGeneration(1);
          // Hold the lock long enough for the second holder to queue behind it.
          await new Promise((resolve) => setTimeout(resolve, 50));
          events.push("first:released");
        }),
        (async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          await repo.runLockedExportJob(TEST_IDS.pdfJob1, (job) => {
            events.push(`second:saw:${job?.status ?? "missing"}:g${job?.generation ?? "-"}`);
            return Promise.resolve();
          });
        })(),
      ]);

      // The second holder's FOR UPDATE blocked until the first transaction
      // committed, so it reads the advanced pending(g2) row — never the old
      // failed(g1) one.
      expect(events).toEqual(["first:saw:failed:g1", "first:released", "second:saw:queued:g2"]);
    });

    it("rolls back the locked generation advance when the callback rejects", async () => {
      await createFailedExportJob(TEST_IDS.pdfJob1);

      await expect(
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        repo.runLockedExportJob(TEST_IDS.pdfJob1, async (_job, writes) => {
          await writes.advanceGeneration(1);
          throw new Error("generation dispatch acknowledgement lost");
        }),
      ).rejects.toThrow("generation dispatch acknowledgement lost");

      // The uncertain enqueue left no trace: the durable row is still
      // failed(1) with its original error, not half-advanced and not
      // compensated.
      const dbRow = await prisma.pdfExportJob.findUnique({
        where: { id: TEST_IDS.pdfJob1 },
      });
      expect(dbRow).toMatchObject({
        status: "failed",
        generation: 1,
        error: "terminal failure",
      });
    });

    it("advances only lifecycle fields and lets the retried export complete", async () => {
      await createFailedExportJob(TEST_IDS.pdfJob2);
      const before = expectDefined(
        await prisma.pdfExportJob.findUnique({
          where: { id: TEST_IDS.pdfJob2 },
        }),
      );

      const enqueuer: PdfExportEnqueuer = {
        enqueue: vi.fn<PdfExportEnqueuer["enqueue"]>().mockResolvedValue(undefined),
      };
      const service = new PdfExportService(
        repo,
        createNullLogger(),
        enqueuer,
        NOOP_PDF_EXPORT_TELEMETRY,
        {
          PDF_BASE_URL: "http://localhost:3000",
          PDF_EXPORT_JWT_SECRET: "test-pdf-export-secret-at-least-32-chars",
        },
      );

      const outcome = await service.retryExportGeneration({
        jobId: TEST_IDS.pdfJob2,
        expectedGeneration: 1,
      });

      expect(outcome).toBe("retried");
      // The transition dispatches a fresh generation-scoped job built from
      // the durable row — never an in-place retry of a retained entry.
      expect(enqueuer.enqueue).toHaveBeenCalledTimes(1);
      expect(enqueuer.enqueue).toHaveBeenCalledWith(
        {
          jobId: TEST_IDS.pdfJob2,
          reportId: testData.report.id,
          generation: 2,
          requestedBy: testData.head.id,
          locale: "ru",
        },
        {},
      );

      const advanced = expectDefined(
        await prisma.pdfExportJob.findUnique({
          where: { id: TEST_IDS.pdfJob2 },
        }),
      );
      expect(advanced).toMatchObject({
        status: "pending",
        generation: 2,
        filePath: null,
        checksum: null,
        error: null,
      });
      // Publication, requester, locale, and template provenance are immutable.
      expect(advanced.reportId).toBe(testData.report.id);
      expect(advanced.requestedBy).toBe(testData.head.id);
      expect(advanced.locale).toBe("ru");
      expect(advanced.templateVersion).toBe("phase-2-pdf-v1");
      expect(advanced.publicationAt.getTime()).toBe(before.publicationAt.getTime());
      expect(advanced.publicationSnapshot).toEqual(before.publicationSnapshot);

      // The advanced pending row is what lets the new generation's
      // completion CAS and terminal handling run unchanged.
      const completed = await repo.saveExportJob({
        jobId: TEST_IDS.pdfJob2,
        reportId: testData.report.id,
        status: "completed",
        generation: 2,
        requestedAt: new Date(),
        completedAt: new Date(),
        checksum: "sha-256-retry",
        templateVersion: "phase-2-pdf-v1",
        artifactUrl: `/pdfs/${TEST_IDS.pdfJob2}.pdf`,
      });
      expect(completed.status).toBe("completed");
    });
  });
});

// Verify queued export identity through the service and real Prisma repository.
describe("PDF enqueue — service against real Prisma repo", () => {
  const prisma = createTestPrisma();
  let repo: PdfExportPrismaRepository;

  async function publishReportFixture(
    testData: Awaited<ReturnType<typeof seedTestData>>,
  ): Promise<void> {
    const publishedAt = new Date("2026-04-15T10:00:00.000Z");
    const sectionOwner = {
      reportSectionId: testData.section.id,
      authorId: testData.lead.id,
      authorName: testData.lead.name,
      groupId: TEST_IDS.group,
      groupName: "Test Group",
    };

    await prisma.$transaction(async (tx) => {
      await tx.report.update({
        where: { id: testData.report.id },
        data: {
          status: "published",
          periodStatus: "published",
          periodState: "published",
          publishedAt,
          publishedById: testData.head.id,
          publishedSnapshot: publishedSnapshotFixture({
            reportId: testData.report.id,
            periodStart: testData.report.periodStart,
            periodEnd: testData.report.periodEnd,
            publishedAt,
            publishedById: testData.head.id,
            sectionOwners: [sectionOwner],
          }),
        },
      });
      await tx.publishedSectionScope.createMany({
        data: [
          {
            reportId: testData.report.id,
            reportSectionId: sectionOwner.reportSectionId,
            authorId: sectionOwner.authorId,
            groupId: sectionOwner.groupId,
          },
        ],
      });
    });
  }

  beforeAll(() => {
    repo = new PdfExportPrismaRepository(prisma as unknown as PrismaService);
  });

  beforeEach(async () => {
    await cleanDatabase();
    vi.stubEnv("AUTH_DEV_MODE", "false");
    vi.stubEnv("AUTH_DEV_MODE_ALLOW_TEST", "true");
    vi.stubEnv("PDF_EXPORT_JWT_SECRET", "integration-test-secret-32-chars-or-more");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    try {
      await cleanDatabase();
    } finally {
      await disconnectTestPrisma();
    }
  });

  it("enqueues non-credential identifiers bound to the requester for a published report", async () => {
    const testData = await seedTestData(prisma);
    await publishReportFixture(testData);

    interface EnqueuedJob {
      reportId: string;
      jobId: string;
      generation: number;
      requestedBy: string;
      locale: string;
    }
    const enqueued: EnqueuedJob[] = [];
    const fakeQueue = {
      enqueue: (data: EnqueuedJob) => {
        enqueued.push(data);
        return Promise.resolve();
      },
    } as unknown as PdfExportEnqueuer;

    const service = new PdfExportService(
      repo,
      createNullLogger(),
      fakeQueue,
      NOOP_PDF_EXPORT_TELEMETRY,
      {
        PDF_BASE_URL: "http://localhost:3000",
        PDF_EXPORT_JWT_SECRET: "test-pdf-export-secret-at-least-32-chars",
      },
    );
    const session: UserSession = {
      userId: testData.head.id,
      email: testData.head.email,
      name: testData.head.name,
      role: testData.head.role,
      activeReportId: testData.report.id,
      activeReportSectionId: null,
      reportingGroupId: testData.head.reportingGroupId ?? undefined,
    };
    await service.requestPdfExport(testData.report.id, session);

    expect(enqueued).toHaveLength(1);
    expect(expectDefined(enqueued[0]).reportId).toBe(testData.report.id);
    expect(expectDefined(enqueued[0]).jobId).toBeTypeOf("string");
    // A fresh export is always dispatched bound to generation 1.
    expect(expectDefined(enqueued[0]).generation).toBe(1);
    // The durable payload must not carry a bearer credential — the worker
    // mints the short-lived render token from this identity at execution time.
    expect(expectDefined(enqueued[0]).requestedBy).toBe(testData.head.id);
    expect(expectDefined(enqueued[0]).locale).toBe("ru");
    const serialized = JSON.stringify(enqueued[0]);
    expect(serialized).not.toContain("authToken");
    expect(serialized).not.toMatch(/eyJ/);
  });

  it("rejects a published report outside the caller's group before enqueue", async () => {
    const testData = await seedTestData(prisma);
    await publishReportFixture(testData);
    const otherGroup = await prisma.reportingGroup.create({
      data: {
        name: "Other Group",
        description: "Outside the report scope",
      },
    });
    const otherHead = await prisma.user.create({
      data: {
        email: "other-head@test.local",
        name: "Other Head",
        lastName: "Other",
        firstName: "Head",
        role: "head",
        samlId: "other-head-test",
        reportingGroupId: otherGroup.id,
      },
    });
    const session: UserSession = {
      userId: otherHead.id,
      email: otherHead.email,
      name: otherHead.name,
      role: otherHead.role,
      activeReportId: testData.report.id,
      activeReportSectionId: null,
      reportingGroupId: otherGroup.id,
    };
    const queue = { enqueue: vi.fn() };
    const service = new PdfExportService(
      repo,
      createNullLogger(),
      queue,
      NOOP_PDF_EXPORT_TELEMETRY,
      {
        PDF_BASE_URL: "http://localhost:3000",
        PDF_EXPORT_JWT_SECRET: "test-pdf-export-secret-at-least-32-chars",
      },
    );

    await expect(service.requestPdfExport(testData.report.id, session)).rejects.toThrow(
      "PDF export is not available for this caller.",
    );
    expect(queue.enqueue).not.toHaveBeenCalled();
  });
});
