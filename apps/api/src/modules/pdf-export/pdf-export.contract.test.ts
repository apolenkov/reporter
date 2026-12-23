import type { PdfExportJob } from "@weeklyreport/shared";
import { AUTH_COOKIE_NAME, LOCALE_COOKIE } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import { expectDefined } from "../../test-utils/expect-defined.js";
import {
  createPdfExportService,
  createRepository,
  draftReport,
  publishedReport,
  reportId,
  requesterSession,
  sessionFor,
  TEST_PDF_SECRET,
  unknownReportId,
} from "./pdf-export.contract.fixtures.js";
import {
  dbStatusToDomain,
  type LockedPdfExportJobRow,
  PdfExportDomainError,
  pdfStatusToDb,
  toDomainStatus,
  toExportJob,
  UnsupportedPdfExportStatusError,
} from "./pdf-export/pdf-export.job-state.js";
import {
  type PdfExportPendingCandidate,
  type PdfExportRetryOutcome,
} from "./pdf-export/pdf-export.ports.js";
import type { PdfExportService } from "./pdf-export-2/pdf-export.service";

beforeEach(() => {
  vi.stubEnv("PDF_EXPORT_JWT_SECRET", TEST_PDF_SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function createMockQueue() {
  return { enqueue: vi.fn() };
}

describe("PdfExportService — contract tests", () => {
  describe("requestPdfExport", () => {
    it("creates a job for a published report", async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const job = await service.requestPdfExport(reportId, requesterSession);

      expect(job).toBeDefined();
      expect(job.reportId).toBe(reportId);
      expect(job.jobId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    });

    it("throws PdfExportDomainError when report is not found", async () => {
      const service = createPdfExportService(createRepository(publishedReport));

      await expect(
        service.requestPdfExport(unknownReportId, requesterSession),
      ).rejects.toBeInstanceOf(PdfExportDomainError);

      await expect(service.requestPdfExport(unknownReportId, requesterSession)).rejects.toThrow(
        "PDF export is not available for this caller.",
      );
    });

    it("throws PdfExportDomainError when report is a draft", async () => {
      const service = createPdfExportService(createRepository(draftReport));

      await expect(service.requestPdfExport(reportId, requesterSession)).rejects.toBeInstanceOf(
        PdfExportDomainError,
      );

      await expect(service.requestPdfExport(reportId, requesterSession)).rejects.toThrow(
        "PDF export requires a published report.",
      );
    });

    it('creates a job with status "queued"', async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const job = await service.requestPdfExport(reportId, requesterSession);

      expect(job.status).toBe("queued");
    });

    it("enqueues a BullMQ job when a queue is provided", async () => {
      // The queue payload carries non-credential identifiers only (reportId,
      // jobId, requestedBy) — never the render JWT, which the worker mints at
      // execution time.
      const originalSecret = process.env.PDF_EXPORT_JWT_SECRET;
      process.env.PDF_EXPORT_JWT_SECRET = "a".repeat(32);
      try {
        const mockQueue = createMockQueue();
        const service = createPdfExportService(createRepository(publishedReport), undefined, {
          queue: mockQueue,
        });

        const job = await service.requestPdfExport(reportId, requesterSession);

        expect(mockQueue.enqueue).toHaveBeenCalledTimes(1);
        expect(mockQueue.enqueue).toHaveBeenCalledWith(
          {
            reportId,
            jobId: job.jobId,
            generation: 1,
            requestedBy: requesterSession.userId,
            locale: "ru",
          },
          {},
        );
        const serialized = JSON.stringify(mockQueue.enqueue.mock.calls[0]?.[0]);
        expect(serialized).not.toContain("authToken");
        expect(serialized).not.toMatch(/eyJ/);
      } finally {
        if (originalSecret === undefined) {
          delete process.env.PDF_EXPORT_JWT_SECRET;
        } else {
          process.env.PDF_EXPORT_JWT_SECRET = originalSecret;
        }
      }
    });

    it("creates a queued job with the no-op enqueuer", async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const job = await service.requestPdfExport(reportId, requesterSession);

      expect(job).toBeDefined();
      expect(job.status).toBe("queued");
    });

    it('sets templateVersion to "phase-2-pdf-v1"', async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const job = await service.requestPdfExport(reportId, requesterSession);

      expect(job.templateVersion).toBe("phase-2-pdf-v1");
    });

    it("rejects a cross-group request before enqueue", async () => {
      const queue = createMockQueue();
      const service = createPdfExportService(createRepository(publishedReport, false), undefined, {
        queue,
      });

      await expect(service.requestPdfExport(reportId, requesterSession)).rejects.toThrow(
        "PDF export is not available for this caller.",
      );
      expect(queue.enqueue).not.toHaveBeenCalled();
    });
  });

  describe("requestPdfExport — job lifecycle", () => {
    it("export job transitions: queued -> completed", async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const job = await service.requestPdfExport(reportId, requesterSession);
      expect(job.status).toBe("queued");

      const completed = await service.markExportCompleted(job.jobId, job.generation, {
        artifactUrl: "/exports/test.pdf",
        checksum: "sha256-test",
      });
      expect(completed.status).toBe("completed");
      expect(completed.completedAt).toBeInstanceOf(Date);
    });

    it("export job failure marks status as failed", async () => {
      const repo = createRepository(publishedReport);
      const service = createPdfExportService(repo);
      const job = await service.requestPdfExport(reportId, requesterSession);

      await service.markExportFailed(job.jobId, job.generation, "Browser crashed");

      const fetched = await service.getPdfExportStatus(job.jobId, requesterSession.userId);
      expect(fetched.status).toBe("failed");
    });

    it("created job has correct reportId and templateVersion", async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const job = await service.requestPdfExport(reportId, requesterSession);

      expect(job.reportId).toBe(reportId);
      expect(job.templateVersion).toBe("phase-2-pdf-v1");
      expect(job.status).toBe("queued");
      expect(job.artifactUrl).toBeNull();
      expect(job.checksum).toBeNull();
      expect(job.completedAt).toBeNull();
    });
  });

  describe("getPdfExportStatus", () => {
    it("returns the job when found", async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const created = await service.requestPdfExport(reportId, requesterSession);

      const fetched = await service.getPdfExportStatus(created.jobId, requesterSession.userId);

      expect(fetched.jobId).toBe(created.jobId);
      expect(fetched.reportId).toBe(reportId);
      expect(fetched.status).toBe("queued");
    });

    it("does not reveal a job to a different requester", async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const ownerId = "00000000-0000-4000-8000-00000000aaaa";
      const otherId = "00000000-0000-4000-8000-00000000bbbb";
      const created = await service.requestPdfExport(reportId, sessionFor(ownerId));

      await expect(service.getPdfExportStatus(created.jobId, otherId)).rejects.toThrow(
        `PDF export job ${created.jobId} was not found.`,
      );
    });

    it("throws PdfExportDomainError when job is not found", async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const missingJobId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

      await expect(
        service.getPdfExportStatus(missingJobId, requesterSession.userId),
      ).rejects.toBeInstanceOf(PdfExportDomainError);

      await expect(
        service.getPdfExportStatus(missingJobId, requesterSession.userId),
      ).rejects.toThrow(`PDF export job ${missingJobId} was not found.`);
    });
  });

  describe("markExportCompleted", () => {
    it('sets status to "completed" with artifactUrl and checksum', async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const queued = await service.requestPdfExport(reportId, requesterSession);

      const completed = await service.markExportCompleted(queued.jobId, queued.generation, {
        artifactUrl: "/exports/report-2026-04.pdf",
        checksum: "sha256-abc123",
      });

      expect(completed.status).toBe("completed");
      expect(completed.artifactUrl).toBe("/exports/report-2026-04.pdf");
      expect(completed.checksum).toBe("sha256-abc123");
    });

    it("sets completedAt timestamp", async () => {
      const service = createPdfExportService(createRepository(publishedReport));
      const queued = await service.requestPdfExport(reportId, requesterSession);

      const before = new Date();
      const completed = await service.markExportCompleted(queued.jobId, queued.generation, {
        artifactUrl: "/exports/report.pdf",
        checksum: "checksum-value",
      });
      const after = new Date();

      expect(completed.completedAt).toBeInstanceOf(Date);
      expect(expectDefined(completed.completedAt).getTime()).toBeGreaterThanOrEqual(
        before.getTime(),
      );
      expect(expectDefined(completed.completedAt).getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe("markExportFailed", () => {
    it("delegates to the repository", async () => {
      const repo = createRepository(publishedReport);
      // spyOn calls through, so the repository still records the failure.
      const markExportFailed = vi.spyOn(repo, "markExportFailed");

      const service = createPdfExportService(repo);
      const queued = await service.requestPdfExport(reportId, requesterSession);

      await service.markExportFailed(queued.jobId, queued.generation, "Renderer timeout");

      expect(markExportFailed).toHaveBeenCalledTimes(1);
      expect(markExportFailed).toHaveBeenCalledWith(
        queued.jobId,
        queued.generation,
        "Renderer timeout",
      );
    });
  });

  describe("buildAuthCookies", () => {
    // PDF_BASE_URL is required (no in-code fallback): its absence throws
    // rather than silently scoping the cookie to localhost.
    it("throws when PDF_BASE_URL is absent (no fallback)", () => {
      const originalBaseUrl = process.env.PDF_BASE_URL;
      delete process.env.PDF_BASE_URL;

      try {
        const service = createPdfExportService(createRepository(publishedReport));
        expect(() => service.buildAuthCookies("jwt-token-value")).toThrow(/PDF_BASE_URL/);
      } finally {
        if (originalBaseUrl !== undefined) {
          process.env.PDF_BASE_URL = originalBaseUrl;
        }
      }
    });

    // The accepted Gotenberg contract scopes the renderer cookie by host.
    it("scopes the Gotenberg cookie to the PDF_BASE_URL hostname for https", () => {
      const originalBaseUrl = process.env.PDF_BASE_URL;
      process.env.PDF_BASE_URL = "https://reports.example.com";

      try {
        const service = createPdfExportService(createRepository(publishedReport));
        const cookies = service.buildAuthCookies("secure-token");

        expect(cookies).toEqual([
          {
            name: AUTH_COOKIE_NAME,
            value: "secure-token",
            domain: "reports.example.com",
            path: "/",
            httpOnly: true,
            sameSite: "Lax",
          },
          {
            name: LOCALE_COOKIE,
            value: "ru",
            domain: "reports.example.com",
            path: "/",
            httpOnly: false,
            sameSite: "Lax",
          },
        ]);
      } finally {
        if (originalBaseUrl === undefined) {
          delete process.env.PDF_BASE_URL;
        } else {
          process.env.PDF_BASE_URL = originalBaseUrl;
        }
      }
    });
  });
});

describe("generation recovery surface contracts", () => {
  // The orphan-scan probe and the retry outcome are the seam the scheduler
  // and admin surfaces bind to — pin the shapes they compiled against.
  it("scanOrphanedPendingExports takes a generation-scoped job probe", () => {
    expectTypeOf<PdfExportService["scanOrphanedPendingExports"]>()
      .parameter(0)
      .toEqualTypeOf<
        (candidate: Pick<PdfExportPendingCandidate, "jobId" | "generation">) => Promise<boolean>
      >();
  });

  it("retryExportGeneration resolves the documented outcome vocabulary", () => {
    expectTypeOf<PdfExportService["retryExportGeneration"]>().parameter(0).toEqualTypeOf<{
      readonly jobId: string;
      readonly expectedGeneration: number;
    }>();
    expectTypeOf<
      PdfExportService["retryExportGeneration"]
    >().returns.resolves.toEqualTypeOf<PdfExportRetryOutcome>();
    expectTypeOf<PdfExportRetryOutcome>().toEqualTypeOf<
      "retried" | "already-advanced" | "ineligible"
    >();
  });

  it("assertPdfExportJobIdentity is the pending+generation pre-render gate", () => {
    expectTypeOf<PdfExportService["assertPdfExportJobIdentity"]>().toEqualTypeOf<
      (identity: {
        readonly jobId: string;
        readonly reportId: string;
        readonly requestedBy: string;
        readonly generation: number;
      }) => Promise<void>
    >();
  });

  it("markExportCompleted claims a generation before artifact metadata", () => {
    expectTypeOf<PdfExportService["markExportCompleted"]>().toEqualTypeOf<
      (
        jobId: string,
        generation: number,
        artifact: { readonly artifactUrl: string; readonly checksum: string },
      ) => Promise<PdfExportJob>
    >();
  });
});

describe("pdf-export job-state mapping", () => {
  function lockedRow(overrides: Partial<LockedPdfExportJobRow> = {}): LockedPdfExportJobRow {
    return {
      id: "759b2767-0f86-41e2-b025-49730ca010e4",
      reportId,
      status: "pending",
      generation: 1,
      locale: "ru",
      templateVersion: "phase-2-pdf-v1",
      filePath: null,
      checksum: null,
      error: null,
      requestedBy: requesterSession.userId,
      createdAt: new Date("2026-06-09T00:00:00Z"),
      updatedAt: new Date("2026-06-09T00:00:00Z"),
      ...overrides,
    };
  }

  it("maps every durable status to its domain status", () => {
    expect(dbStatusToDomain.pending).toBe("queued");
    expect(dbStatusToDomain.completed).toBe("completed");
    expect(dbStatusToDomain.failed).toBe("failed");
    expect(dbStatusToDomain.recovery_required).toBe("recovery_required");
    expect(toDomainStatus("recovery_required")).toBe("recovery_required");
  });

  it("maps every domain status back to its durable status", () => {
    expect(pdfStatusToDb.queued).toBe("pending");
    expect(pdfStatusToDb.completed).toBe("completed");
    expect(pdfStatusToDb.failed).toBe("failed");
    expect(pdfStatusToDb.recovery_required).toBe("recovery_required");
  });

  it("still throws UnsupportedPdfExportStatusError on unknown statuses", () => {
    expect(() => toDomainStatus("paused")).toThrow(UnsupportedPdfExportStatusError);
    expect(() => toExportJob(lockedRow({ status: "paused" }))).toThrow(
      UnsupportedPdfExportStatusError,
    );
  });

  it("carries generation and recovery_required through toExportJob", () => {
    const record = toExportJob(lockedRow({ status: "recovery_required", generation: 3 }));

    expect(record).toMatchObject({
      jobId: "759b2767-0f86-41e2-b025-49730ca010e4",
      reportId,
      status: "recovery_required",
      generation: 3,
      requestedBy: requesterSession.userId,
    });
  });
});
