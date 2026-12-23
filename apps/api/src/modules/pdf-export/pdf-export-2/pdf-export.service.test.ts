import jwt from "jsonwebtoken";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import type { JobEnqueuer } from "../../../infrastructure/bullmq/email-reminder/job-enqueuer.js";
import type { EnvConfig } from "../../../infrastructure/config/env.schema.js";
import { weeklyreportPdfExportRequestsTotal } from "../../../infrastructure/metrics/metrics.registry.js";
import { type AppLogger, createNullLogger } from "../../../lib/logger/logger.js";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { PdfExportDomainError } from "../pdf-export/pdf-export.job-state.js";
import {
  type PdfExportEnqueuer,
  type PdfExportRepository,
  type PdfExportTelemetry,
} from "../pdf-export/pdf-export.ports.js";
import { PdfExportBullmqEnqueuer } from "../pdf-export-bullmq-enqueuer.adapter.js";
import { PdfExportInfrastructureTelemetry } from "../pdf-export-telemetry.adapter.js";
import type { PdfExportService } from "./pdf-export.service";
import {
  createPdfExportService,
  createRepository,
  draftReport,
  getCounterValue,
  publishedReport,
  reportId,
  requesterSession,
  sessionFor,
  TEST_PDF_SECRET,
  verifyPdfExportToken,
} from "./pdf-export.service.fixtures.js";

beforeEach(() => {
  vi.stubEnv("PDF_EXPORT_JWT_SECRET", TEST_PDF_SECRET);
  vi.stubEnv("PDF_BASE_URL", "http://localhost:3000");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("PdfExportService", () => {
  it("rejects a reopened report without creating or enqueuing a job", async () => {
    const repository = createRepository(null);
    const createExportJob = vi.spyOn(repository, "createExportJob");
    const queue = { enqueue: vi.fn() };
    const service = createPdfExportService(repository, undefined, { queue });

    await expect(service.requestPdfExport(reportId, requesterSession)).rejects.toThrow(
      new PdfExportDomainError("PDF export is not available for this caller."),
    );
    expect(createExportJob).not.toHaveBeenCalled();
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it("rejects export requests for unpublished reports", async () => {
    const service = createPdfExportService(createRepository(draftReport));

    await expect(service.requestPdfExport(reportId, requesterSession)).rejects.toBeInstanceOf(
      PdfExportDomainError,
    );
  });

  it("rejects export requests with an unsupported locale", async () => {
    const repository = createRepository(publishedReport);
    const createExportJob = vi.spyOn(repository, "createExportJob");
    const queue = { enqueue: vi.fn() };
    const service = createPdfExportService(repository, undefined, { queue });

    await expect(
      service.requestPdfExport(reportId, requesterSession, {
        requestedByRole: "head",
        locale: "de" as never,
      }),
    ).rejects.toThrow(new PdfExportDomainError("Unsupported PDF export locale."));
    expect(createExportJob).not.toHaveBeenCalled();
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it("creates an async queued export job for a published report", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);

    expect(job.reportId).toBe(reportId);
    expect(job.status).toBe("queued");
    expect(job.templateVersion).toBe("phase-2-pdf-v1");
  });

  it("marks export jobs complete with deterministic metadata", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const queued = await service.requestPdfExport(reportId, requesterSession);
    const completed = await service.markExportCompleted(queued.jobId, queued.generation, {
      artifactUrl: "/exports/report.pdf",
      checksum: "phase-2-demo-checksum",
    });

    expect(completed.status).toBe("completed");
    expect(completed.checksum).toBe("phase-2-demo-checksum");
    expect(completed.artifactUrl).toBe("/exports/report.pdf");
  });

  it("threads requestedBy from the session userId into createExportJob", async () => {
    const capture: { lastRequestedBy?: string } = {};
    const service = createPdfExportService(createRepository(publishedReport, capture));
    const sessionUserId = "00000000-0000-4000-8000-00000000abcd";

    await service.requestPdfExport(reportId, sessionFor(sessionUserId));

    expect(capture.lastRequestedBy).toBe(sessionUserId);
  });

  it("always attributes the job to the required session", async () => {
    const capture: { lastRequestedBy?: string } = {};
    const service = createPdfExportService(createRepository(publishedReport, capture));

    await service.requestPdfExport(reportId, requesterSession);

    expect(capture.lastRequestedBy).toBe(requesterSession.userId);
  });

  it("still rejects unpublished reports even when a requestedBy is supplied", async () => {
    const service = createPdfExportService(createRepository(draftReport));

    await expect(
      service.requestPdfExport(reportId, sessionFor("00000000-0000-4000-8000-00000000abcd")),
    ).rejects.toBeInstanceOf(PdfExportDomainError);
  });

  it("hides export status from a different requester", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const ownerId = "00000000-0000-4000-8000-00000000aaaa";
    const otherId = "00000000-0000-4000-8000-00000000bbbb";
    const job = await service.requestPdfExport(reportId, sessionFor(ownerId));

    await expect(service.getPdfExportStatus(job.jobId, otherId)).rejects.toThrow(
      `PDF export job ${job.jobId} was not found.`,
    );

    await expect(service.getPdfExportStatus(job.jobId, ownerId)).resolves.toMatchObject({
      jobId: job.jobId,
    });

    expectTypeOf<PdfExportService["getPdfExportStatus"]>().parameter(1).toEqualTypeOf<string>();
  });

  it("rejects an out-of-scope report before enqueue", async () => {
    const queue = { enqueue: vi.fn() };
    const service = createPdfExportService(
      createRepository(publishedReport, undefined, false),
      undefined,
      { queue },
    );

    await expect(service.requestPdfExport(reportId, requesterSession)).rejects.toThrow(
      "PDF export is not available for this caller.",
    );
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it("does not increment requests_total when enqueue fails", async () => {
    const queue = {
      enqueue: vi.fn().mockRejectedValue(new Error("Redis down")),
    };
    const service = createPdfExportService(createRepository(publishedReport), undefined, {
      queue,
      telemetry: new PdfExportInfrastructureTelemetry(null),
    });
    const before = await getCounterValue(weeklyreportPdfExportRequestsTotal, {
      role: "head",
    });

    await expect(
      service.requestPdfExport(reportId, requesterSession, { requestedByRole: "head" }),
    ).rejects.toThrow("Redis down");

    expect(
      await getCounterValue(weeklyreportPdfExportRequestsTotal, {
        role: "head",
      }),
    ).toBe(before);
  });

  it("requires real logger and telemetry collaborators at the composition boundary", () => {
    // The constructor must demand a real logger and telemetry (no
    // `?? createNullLogger()` / NOOP default), so a miswired module fails to
    // compile instead of silently degrading.
    expectTypeOf<ConstructorParameters<typeof PdfExportService>>().toEqualTypeOf<
      [
        PdfExportRepository,
        AppLogger,
        PdfExportEnqueuer,
        PdfExportTelemetry,
        Pick<EnvConfig, "PDF_BASE_URL" | "PDF_EXPORT_JWT_SECRET">,
      ]
    >();
  });

  it.each([false, true])(
    "preserves the initial enqueue error when compensation fails=%s",
    async (compensationFails) => {
      const capture: { lastCreatedJobId?: string } = {};
      const repository = createRepository(publishedReport, capture);
      const dispatchError = new Error("Redis connection closed during queue add");
      const compensationError = new Error("PostgreSQL connection terminated during failure write");
      const logger = { ...createNullLogger(), error: vi.fn() };
      const add = vi.fn<JobEnqueuer["add"]>(async (name, data, options) => {
        const jobId = expectDefined(capture.lastCreatedJobId);
        const pending = await repository.getExportJob(jobId);
        expect(pending).toMatchObject({
          jobId,
          reportId,
          status: "queued",
          generation: 1,
          requestedBy: requesterSession.userId,
        });
        expect(name).toBe("generate");
        expect(data).toMatchObject({
          jobId,
          reportId,
          generation: 1,
          requestedBy: requesterSession.userId,
        });
        expect(options).toMatchObject({ jobId: `${jobId}-g1` });
        throw dispatchError;
      });
      if (compensationFails) {
        vi.spyOn(repository, "markExportFailed").mockImplementation(
          async (jobId, generation, message) => {
            expect(await repository.getExportJob(jobId)).toMatchObject({
              jobId,
              status: "queued",
              generation,
              requestedBy: requesterSession.userId,
            });
            expect(generation).toBe(1);
            expect(message).toBe(dispatchError.message);
            throw compensationError;
          },
        );
      }
      const service = createPdfExportService(repository, logger, {
        queue: new PdfExportBullmqEnqueuer({ add }),
      });

      await expect(service.requestPdfExport(reportId, requesterSession)).rejects.toBe(
        dispatchError,
      );

      const jobId = expectDefined(capture.lastCreatedJobId);
      expect(await service.getPdfExportStatus(jobId, requesterSession.userId)).toMatchObject({
        jobId,
        generation: 1,
        status: compensationFails ? "queued" : "failed",
      });
      expect(logger.error).toHaveBeenCalledWith("PDF export job failed", {
        jobId,
        generation: 1,
        error: dispatchError.message,
      });
      if (compensationFails) {
        expect(logger.error).toHaveBeenCalledWith("PDF export failure compensation failed", {
          jobId,
          reportId,
          generation: 1,
          error: compensationError.message,
        });
      } else {
        expect(logger.error).toHaveBeenCalledTimes(1);
      }
    },
  );

  // Role-labelled counter. Three labels exercised (head | viewer | system)
  // confirm the optional `requestedByRole` is threaded through and the
  // omission path defaults to 'system' (worker / cron callers).
  it("bumps weeklyreport_pdf_export_requests_total{role} per call", async () => {
    const service = createPdfExportService(createRepository(publishedReport), undefined, {
      telemetry: new PdfExportInfrastructureTelemetry(null),
    });
    const beforeHead = await getCounterValue(weeklyreportPdfExportRequestsTotal, {
      role: "head",
    });
    const beforeViewer = await getCounterValue(weeklyreportPdfExportRequestsTotal, {
      role: "viewer",
    });
    const beforeSystem = await getCounterValue(weeklyreportPdfExportRequestsTotal, {
      role: "system",
    });

    await service.requestPdfExport(reportId, sessionFor("u-head"), { requestedByRole: "head" });
    await service.requestPdfExport(reportId, sessionFor("u-viewer", "viewer"), {
      requestedByRole: "viewer",
    });
    await service.requestPdfExport(reportId, requesterSession);

    expect(
      await getCounterValue(weeklyreportPdfExportRequestsTotal, {
        role: "head",
      }),
    ).toBe(beforeHead + 1);
    expect(
      await getCounterValue(weeklyreportPdfExportRequestsTotal, {
        role: "viewer",
      }),
    ).toBe(beforeViewer + 1);
    expect(
      await getCounterValue(weeklyreportPdfExportRequestsTotal, {
        role: "system",
      }),
    ).toBe(beforeSystem + 1);
  });
});

describe("PDF export JWT signing", () => {
  const PDF_SECRET = "integration-test-secret-32-chars-or-more";

  beforeEach(() => {
    vi.stubEnv("PDF_EXPORT_JWT_SECRET", PDF_SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("signPdfExportToken throws PdfExportDomainError when secret is missing", () => {
    vi.stubEnv("PDF_EXPORT_JWT_SECRET", "");
    const service = createPdfExportService(createRepository(publishedReport));

    expect(() =>
      service.signPdfExportToken(reportId, "00000000-0000-4000-8000-000000000001", "requester-1"),
    ).toThrow(PdfExportDomainError);
  });

  it("signPdfExportToken throws PdfExportDomainError when secret is too short (<32 chars)", () => {
    // 17 chars: under the 32-char floor.
    vi.stubEnv("PDF_EXPORT_JWT_SECRET", "seventeen-chars-x");
    const service = createPdfExportService(createRepository(publishedReport));

    expect(() =>
      service.signPdfExportToken(reportId, "00000000-0000-4000-8000-000000000001", "requester-1"),
    ).toThrow(PdfExportDomainError);
  });

  it("verifyPdfExportToken throws when secret is too short (<32 chars)", () => {
    // 17 chars: under the 32-char floor.
    vi.stubEnv("PDF_EXPORT_JWT_SECRET", "seventeen-chars-x");

    expect(() => verifyPdfExportToken("any.signed.token")).toThrow(/>= 32 characters/);
  });

  it("signPdfExportToken produces a JWT carrying claim {reportId} and exp ≤ 5min", () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const before = Math.floor(Date.now() / 1000);
    const token = service.signPdfExportToken(
      reportId,
      "00000000-0000-4000-8000-000000000001",
      "requester-1",
    );
    const after = Math.floor(Date.now() / 1000);

    expect(token).toMatch(/^eyJ/); // JWT header prefix
    const decoded = jwt.verify(token, PDF_SECRET) as {
      reportId: string;
      iat: number;
      exp: number;
    };
    expect(decoded.reportId).toBe(reportId);
    expect(decoded.exp - decoded.iat).toBe(5 * 60);
    expect(decoded.exp).toBeGreaterThanOrEqual(before + 5 * 60);
    expect(decoded.exp).toBeLessThanOrEqual(after + 5 * 60 + 1);
  });

  it("requestPdfExport enqueues non-credential identifiers bound to the requester", async () => {
    interface EnqueuedJob {
      reportId: string;
      jobId: string;
      generation: number;
      requestedBy: string;
    }
    const enqueued: EnqueuedJob[] = [];
    const fakeQueue = {
      enqueue: (data: EnqueuedJob) => {
        enqueued.push(data);
        return Promise.resolve();
      },
    };

    const service = createPdfExportService(createRepository(publishedReport), undefined, {
      queue: fakeQueue,
    });
    await service.requestPdfExport(reportId, requesterSession);

    expect(enqueued).toHaveLength(1);
    expect(expectDefined(enqueued[0]).reportId).toBe(reportId);
    expect(expectDefined(enqueued[0]).jobId).toBeTypeOf("string");
    expect(expectDefined(enqueued[0]).generation).toBe(1);
    expect(expectDefined(enqueued[0]).requestedBy).toBe(requesterSession.userId);
  });

  it("never persists a bearer credential in the serialized job payload", async () => {
    // The durable BullMQ payload must not carry the short-lived render JWT (or
    // any JWT-shaped credential); the worker mints one at execution time.
    const enqueued: unknown[] = [];
    const fakeQueue = {
      enqueue: (data: unknown) => {
        enqueued.push(data);
        return Promise.resolve();
      },
    };

    const service = createPdfExportService(createRepository(publishedReport), undefined, {
      queue: fakeQueue,
    });
    await service.requestPdfExport(reportId, requesterSession);

    const serialized = JSON.stringify(enqueued[0]);
    expect(serialized).not.toContain("authToken");
    expect(serialized).not.toMatch(/eyJ/);
  });
});

describe("markExportFailed", () => {
  it("updates job status to failed with error message", async () => {
    const repo = createRepository(publishedReport);
    const service = createPdfExportService(repo);

    const queued = await service.requestPdfExport(reportId, requesterSession);

    await service.markExportFailed(queued.jobId, queued.generation, "timeout error");

    const job = await service.getPdfExportStatus(queued.jobId, requesterSession.userId);
    expect(job.status).toBe("failed");
  });

  it("calls repository.markExportFailed with correct parameters", async () => {
    const repo = createRepository(publishedReport);
    const markExportFailedSpy = vi.spyOn(repo, "markExportFailed");

    const service = createPdfExportService(repo);
    const queued = await service.requestPdfExport(reportId, requesterSession);

    await service.markExportFailed(queued.jobId, queued.generation, "browser crashed");

    expect(markExportFailedSpy).toHaveBeenCalledExactlyOnceWith(
      queued.jobId,
      queued.generation,
      "browser crashed",
    );
  });
});
