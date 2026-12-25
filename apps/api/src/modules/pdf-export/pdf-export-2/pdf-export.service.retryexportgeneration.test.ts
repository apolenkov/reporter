import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type PdfExportEnqueueInput,
  type PdfExportPendingCandidate,
} from "../pdf-export/pdf-export.ports.js";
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

describe("retryExportGeneration", () => {
  it("advances a failed row exactly one generation and issues the generation add inside the dispatch lock", async () => {
    const events: string[] = [];
    const repository = createRepository(publishedReport, { events });
    const queue = {
      enqueue: vi.fn(() => {
        events.push("queue:add");
        return Promise.resolve();
      }),
    };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await service.requestPdfExport(reportId, requesterSession);
    await service.markExportFailed(job.jobId, job.generation, "render crashed");
    events.length = 0;
    queue.enqueue.mockClear();

    const outcome = await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    expect(outcome).toBe("retried");
    expect(queue.enqueue).toHaveBeenCalledExactlyOnceWith(
      {
        reportId,
        jobId: job.jobId,
        generation: 2,
        requestedBy: requesterSession.userId,
        locale: "ru",
      },
      {},
    );
    // Phase A commits pending(2), then phase B holds the row lock while the
    // generation-2 add is issued — the same lane quarantine serializes on.
    expect(events).toEqual([
      "lock:acquire",
      "lock:release",
      "lock:acquire",
      "queue:add",
      "lock:release",
    ]);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 2 });
  });

  it("advances a recovery_required row and clears the terminal artifact fields", async () => {
    const repository = createRepository(publishedReport);
    const queue = { enqueue: vi.fn().mockResolvedValue(undefined) };
    const service = createPdfExportService(repository, undefined, { queue });
    const jobId = crypto.randomUUID();
    await seedExportJob(repository, {
      jobId,
      status: "recovery_required",
      artifactUrl: `/pdfs/${jobId}.pdf`,
      checksum: "stale-sha",
    });

    const outcome = await service.retryExportGeneration({
      jobId,
      expectedGeneration: 1,
    });

    expect(outcome).toBe("retried");
    expect(queue.enqueue).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ jobId, generation: 2 }),
      {},
    );
    await expect(service.getPdfExportStatus(jobId, requesterSession.userId)).resolves.toMatchObject(
      {
        status: "queued",
        generation: 2,
        artifactUrl: null,
        checksum: null,
      },
    );
  });

  it("returns already-advanced on a stale repeat without writing or enqueuing again", async () => {
    const repository = createRepository(publishedReport);
    const queue = { enqueue: vi.fn().mockResolvedValue(undefined) };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await seedExportJob(repository, { status: "failed" });
    await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });
    expect(queue.enqueue).toHaveBeenCalledTimes(1);

    const repeat = await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    expect(repeat).toBe("already-advanced");
    expect(queue.enqueue).toHaveBeenCalledTimes(1);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 2 });
  });

  it("writes nothing for a pending row named by its own generation", async () => {
    const repository = createRepository(publishedReport);
    const queue = { enqueue: vi.fn() };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await seedExportJob(repository);

    const outcome = await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    expect(outcome).toBe("ineligible");
    expect(queue.enqueue).not.toHaveBeenCalled();
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 1 });
  });

  it("writes nothing for a completed row", async () => {
    const repository = createRepository(publishedReport);
    const queue = { enqueue: vi.fn() };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await seedExportJob(repository);
    await service.markExportCompleted(job.jobId, job.generation, {
      artifactUrl: `/pdfs/${job.jobId}.pdf`,
      checksum: "sha-256",
    });

    const outcome = await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    expect(outcome).toBe("ineligible");
    expect(queue.enqueue).not.toHaveBeenCalled();
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "completed", generation: 1 });
  });

  it("never re-derives the generation: a retained g1 action cannot advance a row failed at g2", async () => {
    // The failed-job list retains the generation-1 queue entry while the row
    // already advanced to g2 and failed there — the bound expectedGeneration
    // fails the locked check and nothing is written.
    const repository = createRepository(publishedReport);
    const queue = { enqueue: vi.fn() };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await seedExportJob(repository, {
      status: "failed",
      generation: 2,
    });

    const outcome = await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    expect(outcome).toBe("ineligible");
    expect(queue.enqueue).not.toHaveBeenCalled();
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "failed", generation: 2 });
  });

  it("returns ineligible for a missing row and for a malformed expectedGeneration", async () => {
    const repository = createRepository(publishedReport);
    const queue = { enqueue: vi.fn() };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await seedExportJob(repository, { status: "failed" });
    const runLocked = vi.spyOn(repository, "runLockedExportJob");

    await expect(
      service.retryExportGeneration({
        jobId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        expectedGeneration: 1,
      }),
    ).resolves.toBe("ineligible");
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      await expect(
        service.retryExportGeneration({
          jobId: job.jobId,
          expectedGeneration: bad,
        }),
      ).resolves.toBe("ineligible");
    }

    expect(queue.enqueue).not.toHaveBeenCalled();
    // The malformed inputs never reach the row lock — fail closed cheaply.
    expect(runLocked).toHaveBeenCalledTimes(1);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "failed", generation: 1 });
  });

  it("leaves the committed pending generation recoverable when the queue add throws", async () => {
    // A Redis error — including a lost ack where the command may have been
    // issued — can never be compensated once the lock releases. The row
    // stays pending(2): never failed, never rolled back, recoverable by the
    // orphan scan plus a later retry.
    const repository = createRepository(publishedReport);
    const queue = {
      enqueue: vi.fn().mockRejectedValue(new Error("Redis down")),
    };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await seedExportJob(repository, { status: "failed" });

    await expect(
      service.retryExportGeneration({
        jobId: job.jobId,
        expectedGeneration: 1,
      }),
    ).rejects.toThrow("Redis down");

    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 2 });

    await service.scanOrphanedPendingExports(() => Promise.resolve(false));
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({
      status: "recovery_required",
      generation: 2,
    });

    queue.enqueue.mockResolvedValue(undefined);
    const second = await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 2,
    });
    expect(second).toBe("retried");
    expect(queue.enqueue).toHaveBeenLastCalledWith(
      expect.objectContaining({ jobId: job.jobId, generation: 3 }),
      {},
    );
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 3 });
  });

  it("keeps the committed generation live to the orphan scan when a recorded add loses its ack", async () => {
    // Accepted add, lost ack: the generation-2 job reached the queue — the
    // enqueue recorded it — but the reply was lost, so the dispatch leg
    // threw. The committed pending(2) row is not an orphan: a stale repeat
    // adds nothing, and the scan's probe observes the stored
    // generation-scoped job instead of quarantining the row.
    const enqueued: PdfExportEnqueueInput[] = [];
    const queue = {
      enqueue: vi.fn((input: PdfExportEnqueueInput) => {
        enqueued.push(input);
        return Promise.reject(new Error("Redis ack lost"));
      }),
    };
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await seedExportJob(repository, { status: "failed" });

    await expect(
      service.retryExportGeneration({
        jobId: job.jobId,
        expectedGeneration: 1,
      }),
    ).rejects.toThrow("Redis ack lost");

    expect(enqueued).toEqual([expect.objectContaining({ jobId: job.jobId, generation: 2 })]);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 2 });

    // A stale repeat bound to the pre-retry generation adds nothing.
    await expect(
      service.retryExportGeneration({
        jobId: job.jobId,
        expectedGeneration: 1,
      }),
    ).resolves.toBe("already-advanced");
    expect(queue.enqueue).toHaveBeenCalledTimes(1);

    // The probe reads the same recorded queue state the real adapter scans
    // (`${jobId}-g${generation}`): the live generation-2 job is seen and the
    // row stays pending.
    const probe = vi
      .fn()
      .mockImplementation((candidate: Pick<PdfExportPendingCandidate, "jobId" | "generation">) =>
        Promise.resolve(
          enqueued.some(
            (entry) => entry.jobId === candidate.jobId && entry.generation === candidate.generation,
          ),
        ),
      );

    const summary = await service.scanOrphanedPendingExports(probe);

    expect(probe).toHaveBeenCalledExactlyOnceWith({
      jobId: job.jobId,
      generation: 2,
    });
    expect(summary).toMatchObject({ inspected: 1, quarantined: 0, failed: 0 });
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 2 });
  });

  it("performs no queue add when a quarantine commits between the advance and the dispatch leg", async () => {
    // Quarantine-first lock order for the retry dispatcher: the orphan scan
    // wins the row lock between phase A's commit and phase B's verify, so
    // the dispatcher observes recovery_required(2) and adds nothing.
    const repository = createRepository(publishedReport);
    const queue = { enqueue: vi.fn().mockResolvedValue(undefined) };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await seedExportJob(repository, { status: "failed" });
    const baseRunLocked = repository.runLockedExportJob.bind(repository);
    let lock = 0;
    vi.spyOn(repository, "runLockedExportJob").mockImplementation((jobId, run) => {
      lock += 1;
      if (lock === 2 && jobId === job.jobId) {
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        return baseRunLocked(jobId, (_row, writes) => writes.markRecoveryRequired(2)).then(() =>
          baseRunLocked(jobId, run),
        );
      }
      return baseRunLocked(jobId, run);
    });

    const outcome = await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    // The generation still advanced — the dispatch leg alone was preempted.
    expect(outcome).toBe("retried");
    expect(queue.enqueue).not.toHaveBeenCalled();
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({
      status: "recovery_required",
      generation: 2,
    });
  });

  it("preserves English locale from the durable row on retry even with no queue job", async () => {
    const repository = createRepository(publishedReport);
    const queue = { enqueue: vi.fn().mockResolvedValue(undefined) };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await service.requestPdfExport(reportId, requesterSession, {
      requestedByRole: "head",
      locale: "en",
    });
    await service.markExportFailed(job.jobId, job.generation, "render crashed");
    queue.enqueue.mockClear();

    const outcome = await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    expect(outcome).toBe("retried");
    expect(queue.enqueue).toHaveBeenCalledExactlyOnceWith(
      {
        reportId,
        jobId: job.jobId,
        generation: 2,
        requestedBy: requesterSession.userId,
        locale: "en",
      },
      {},
    );
  });

  it("preserves English locale when retrying a quarantined recovery_required row", async () => {
    const repository = createRepository(publishedReport);
    const queue = { enqueue: vi.fn().mockResolvedValue(undefined) };
    const service = createPdfExportService(repository, undefined, { queue });
    const job = await seedExportJob(repository, { status: "recovery_required" }, "en");

    const outcome = await service.retryExportGeneration({
      jobId: job.jobId,
      expectedGeneration: 1,
    });

    expect(outcome).toBe("retried");
    expect(queue.enqueue).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        jobId: job.jobId,
        generation: 2,
        locale: "en",
      }),
      {},
    );
  });
});
