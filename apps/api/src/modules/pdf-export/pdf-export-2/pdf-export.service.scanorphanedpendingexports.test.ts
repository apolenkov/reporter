import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type AppLogger, createNullLogger } from "../../../lib/logger/logger.js";
import {
  PdfExportDomainError,
  PdfExportStateConflictError,
} from "../pdf-export/pdf-export.job-state.js";
import {
  createPdfExportService,
  createRepository,
  publishedReport,
  reportId,
  requesterSession,
  seedExportJob,
  TEST_PDF_SECRET,
} from "./pdf-export.service.fixtures.js";

beforeEach(() => {
  vi.stubEnv("PDF_EXPORT_JWT_SECRET", TEST_PDF_SECRET);
  vi.stubEnv("PDF_BASE_URL", "http://localhost:3000");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("scanOrphanedPendingExports", () => {
  it("quarantines an aged pending row whose generation queue job is confirmed absent", async () => {
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository);
    const job = await seedExportJob(repository);
    const probe = vi.fn().mockResolvedValue(false);

    const summary = await service.scanOrphanedPendingExports(probe);

    // The probe sees only the generation-scoped identity; the queue id
    // `${jobId}-g${generation}` is the caller's translation.
    expect(probe).toHaveBeenCalledExactlyOnceWith({
      jobId: job.jobId,
      generation: 1,
    });
    expect(summary).toMatchObject({ inspected: 1, quarantined: 1, failed: 0 });
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({
      status: "recovery_required",
      generation: 1,
    });
  });

  it("keeps the row pending when the probe observes the committed generation job", async () => {
    // Dispatch-first lock order: the committed add is what the quarantine
    // probe observes while holding the row lock.
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository);
    const job = await seedExportJob(repository);
    const probe = vi.fn().mockResolvedValue(true);

    const summary = await service.scanOrphanedPendingExports(probe);

    expect(summary).toMatchObject({ inspected: 1, quarantined: 0, failed: 0 });
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 1 });
  });

  it("never probes a pending row younger than the orphan threshold", async () => {
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository);
    const job = await seedExportJob(repository, {
      requestedAt: new Date(),
    });
    const probe = vi.fn();

    const summary = await service.scanOrphanedPendingExports(probe);

    expect(probe).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ inspected: 0, quarantined: 0, failed: 0 });
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 1 });
  });

  it("treats a Redis probe error as unknown — the row stays pending and the pass continues", async () => {
    const repository = createRepository(publishedReport);
    const logger: AppLogger = { ...createNullLogger(), error: vi.fn() };
    const service = createPdfExportService(repository, logger);
    const failing = await seedExportJob(repository);
    const later = await seedExportJob(repository, {
      requestedAt: new Date("2026-04-02T00:00:00.000Z"),
    });
    const probe = vi
      .fn()
      .mockImplementation(({ jobId }: { jobId: string }) =>
        jobId === failing.jobId
          ? Promise.reject(new Error("Redis timeout"))
          : Promise.resolve(false),
      );

    const summary = await service.scanOrphanedPendingExports(probe);

    expect(summary).toMatchObject({ inspected: 2, quarantined: 1, failed: 1 });
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining("orphan"),
      expect.objectContaining({ jobId: failing.jobId }),
    );
    await expect(
      service.getPdfExportStatus(failing.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 1 });
    await expect(
      service.getPdfExportStatus(later.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "recovery_required", generation: 1 });
  });

  it("advances the keyset past every inspected row and terminates at the pass-start bound", async () => {
    // More aged rows than one scan page: live queue jobs still advance the
    // cursor, so a later-page orphan is reached instead of starving the pass.
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository);
    for (let i = 0; i < 105; i += 1) {
      await seedExportJob(repository);
    }
    // The orphan sorts last in the (createdAt, id) keyset, landing on the
    // second page — unreachable if live rows did not advance the cursor.
    const orphan = await seedExportJob(repository, {
      requestedAt: new Date("2026-04-01T00:01:00.000Z"),
    });
    const probe = vi
      .fn()
      .mockImplementation(({ jobId }: { jobId: string }) =>
        Promise.resolve(jobId !== orphan.jobId),
      );
    const listSpy = vi.spyOn(repository, "listPendingExportCandidates");

    const summary = await service.scanOrphanedPendingExports(probe);

    expect(summary).toMatchObject({
      inspected: 106,
      quarantined: 1,
      failed: 0,
    });
    await expect(
      service.getPdfExportStatus(orphan.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "recovery_required" });
    // One fixed pass-start bound on every page — rows created during the
    // pass are never chased.
    const bounds = new Set(listSpy.mock.calls.map((call) => call[0].getTime()));
    expect(bounds.size).toBe(1);
  });

  it("skips a candidate whose row advanced between the listing and the lock", async () => {
    // A retry committed pending(2) after the page was listed: the locked
    // recheck declines the stale generation-1 candidate without probing.
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository);
    const job = await seedExportJob(repository, { generation: 2 });
    vi.spyOn(repository, "listPendingExportCandidates")
      .mockResolvedValueOnce([
        {
          jobId: job.jobId,
          generation: 1,
          createdAt: job.requestedAt,
        },
      ])
      .mockResolvedValue([]);
    const probe = vi.fn();

    const summary = await service.scanOrphanedPendingExports(probe);

    expect(probe).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ inspected: 1, quarantined: 0 });
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 2 });
  });

  it("skips a candidate whose row left pending before the lock", async () => {
    // A terminal write committed failed(1) after the listing snapshot.
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository);
    const job = await seedExportJob(repository, { status: "failed" });
    vi.spyOn(repository, "listPendingExportCandidates")
      .mockResolvedValueOnce([
        {
          jobId: job.jobId,
          generation: 1,
          createdAt: job.requestedAt,
        },
      ])
      .mockResolvedValue([]);
    const probe = vi.fn();

    const summary = await service.scanOrphanedPendingExports(probe);

    expect(probe).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ inspected: 1, quarantined: 0 });
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "failed", generation: 1 });
  });
});

describe("assertPdfExportJobIdentity (pre-render gate)", () => {
  it("accepts the identity of a pending row at the dispatched generation", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);

    await expect(
      service.assertPdfExportJobIdentity({
        jobId: job.jobId,
        reportId,
        requestedBy: requesterSession.userId,
        generation: job.generation,
      }),
    ).resolves.toBeUndefined();
  });

  it("rejects a payload generation older than the row's pending generation", async () => {
    // A generation-1 queue job executing after the retry committed pending(2)
    // never renders and never writes.
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository);
    const job = await seedExportJob(repository, { status: "failed" });
    await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    await expect(
      service.assertPdfExportJobIdentity({
        jobId: job.jobId,
        reportId,
        requestedBy: requesterSession.userId,
        generation: 1,
      }),
    ).rejects.toBeInstanceOf(PdfExportDomainError);
  });

  it("rejects a terminal row even at the matching generation", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);
    await service.markExportFailed(job.jobId, job.generation, "crashed");

    await expect(
      service.assertPdfExportJobIdentity({
        jobId: job.jobId,
        reportId,
        requestedBy: requesterSession.userId,
        generation: job.generation,
      }),
    ).rejects.toBeInstanceOf(PdfExportDomainError);
  });

  it("still rejects an identity that mismatches the durable row", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);

    await expect(
      service.assertPdfExportJobIdentity({
        jobId: job.jobId,
        reportId,
        requestedBy: "00000000-0000-4000-8000-00000000bbbb",
        generation: job.generation,
      }),
    ).rejects.toBeInstanceOf(PdfExportDomainError);
  });
});

describe("generation-fenced terminal writes", () => {
  it("fences completion to the claimed generation — a stale worker cannot terminalize the current row", async () => {
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository);
    const job = await seedExportJob(repository, { status: "failed" });
    await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    // A generation-1 worker finishing late claims its own generation; the
    // pending(2) row rejects the write and stays queued.
    await expect(
      service.markExportCompleted(job.jobId, 1, {
        artifactUrl: `/pdfs/${job.jobId}.pdf`,
        checksum: "stale-sha",
      }),
    ).rejects.toBeInstanceOf(PdfExportStateConflictError);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 2 });
  });

  it("treats a stale-generation failure write as an idempotent no-op", async () => {
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository);
    const job = await seedExportJob(repository, { status: "failed" });
    await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    await service.markExportFailed(job.jobId, 1, "late g1 failure");

    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 2 });
  });
});
