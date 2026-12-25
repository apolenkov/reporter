import { AUTH_COOKIE_NAME, LOCALE_COOKIE } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type PdfExportEnqueueInput } from "../pdf-export/pdf-export.ports.js";
import {
  createPdfExportService,
  createRepository,
  exportIdentity,
  publishedReport,
  reportId,
  requesterSession,
  terminalState,
  TEST_PDF_SECRET,
} from "./pdf-export.service.fixtures.js";

beforeEach(() => {
  vi.stubEnv("PDF_EXPORT_JWT_SECRET", TEST_PDF_SECRET);
  vi.stubEnv("PDF_BASE_URL", "http://localhost:3000");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("buildAuthCookies", () => {
  it("uses the canonical session and Russian default locale cookies", () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const cookies = service.buildAuthCookies("test-jwt-token");

    expect(cookies).toHaveLength(2);
    expect(cookies[0]?.name).toBe(AUTH_COOKIE_NAME);
    expect(cookies[0]?.value).toBe("test-jwt-token");
    expect(cookies[1]).toEqual({
      name: LOCALE_COOKIE,
      value: "ru",
      domain: "localhost",
      path: "/",
      httpOnly: false,
      sameSite: "Lax",
    });
  });

  it("sets the locale cookie to en when English render locale is requested", () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const cookies = service.buildAuthCookies("test-jwt-token", "en");

    expect(cookies).toHaveLength(2);
    expect(cookies[1]).toEqual({
      name: LOCALE_COOKIE,
      value: "en",
      domain: "localhost",
      path: "/",
      httpOnly: false,
      sameSite: "Lax",
    });
  });

  it("sets httpOnly to true for security", () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const cookies = service.buildAuthCookies("test-jwt-token");

    expect(cookies[0]?.httpOnly).toBe(true);
  });

  it("scopes the cookie to the PDF_BASE_URL hostname", () => {
    const originalEnv = process.env.PDF_BASE_URL;
    process.env.PDF_BASE_URL = "https://reports.example.com";

    try {
      const service = createPdfExportService(createRepository(publishedReport));
      const cookies = service.buildAuthCookies("test-jwt-token");

      expect(cookies[0]?.domain).toBe("reports.example.com");
      expect(cookies[0]?.path).toBe("/");
    } finally {
      if (originalEnv === undefined) {
        delete process.env.PDF_BASE_URL;
      } else {
        process.env.PDF_BASE_URL = originalEnv;
      }
    }
  });

  it("produces a domain-scoped cookie for localhost", () => {
    const originalEnv = process.env.PDF_BASE_URL;
    process.env.PDF_BASE_URL = "http://localhost:3000";

    try {
      const service = createPdfExportService(createRepository(publishedReport));
      const cookies = service.buildAuthCookies("test-jwt-token");

      expect(cookies[0]?.domain).toBe("localhost");
      expect(cookies[0]?.path).toBe("/");
      expect(cookies[0]).not.toHaveProperty("url");
      expect(cookies[0]).not.toHaveProperty("secure");
      expect(cookies[0]?.httpOnly).toBe(true);
      expect(cookies[0]?.sameSite).toBe("Lax");
    } finally {
      if (originalEnv === undefined) {
        delete process.env.PDF_BASE_URL;
      } else {
        process.env.PDF_BASE_URL = originalEnv;
      }
    }
  });

  it("produces a domain-scoped cookie for an IP-based PDF_BASE_URL", () => {
    const originalEnv = process.env.PDF_BASE_URL;
    process.env.PDF_BASE_URL = "http://127.0.0.1:3000";

    try {
      const service = createPdfExportService(createRepository(publishedReport));
      const cookies = service.buildAuthCookies("test-jwt-token");

      expect(cookies[0]?.domain).toBe("127.0.0.1");
    } finally {
      if (originalEnv === undefined) {
        delete process.env.PDF_BASE_URL;
      } else {
        process.env.PDF_BASE_URL = originalEnv;
      }
    }
  });

  it("produces a domain-scoped cookie for a behind-proxy internal hostname", () => {
    const originalEnv = process.env.PDF_BASE_URL;
    process.env.PDF_BASE_URL = "http://web-internal.default.svc.cluster.local:3000";

    try {
      const service = createPdfExportService(createRepository(publishedReport));
      const cookies = service.buildAuthCookies("test-jwt-token");

      expect(cookies[0]?.domain).toBe("web-internal.default.svc.cluster.local");
    } finally {
      if (originalEnv === undefined) {
        delete process.env.PDF_BASE_URL;
      } else {
        process.env.PDF_BASE_URL = originalEnv;
      }
    }
  });
});

describe("requestPdfExport + getPdfExportStatus round trip", () => {
  it("returns the latest async export status for an existing job", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const queued = await service.requestPdfExport(reportId, requesterSession);
    const completed = await service.markExportCompleted(queued.jobId, queued.generation, {
      artifactUrl: "/exports/report.pdf",
      checksum: "phase-2-demo-checksum",
    });

    await expect(
      service.getPdfExportStatus(queued.jobId, requesterSession.userId),
    ).resolves.toMatchObject({
      jobId: completed.jobId,
      status: "completed",
      artifactUrl: completed.artifactUrl,
      checksum: completed.checksum,
    });
  });
});

describe("reconcileTerminalState", () => {
  it("marks a queued export failed from the queue state loaded inside the lock", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);

    const applied = await service.reconcileTerminalState(exportIdentity(job), () =>
      Promise.resolve(terminalState(job, { status: "failed", error: "browser crashed" })),
    );

    expect(applied).toBe(true);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "failed" });
  });

  it("marks a queued export completed through the canonical artifact result", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);

    const applied = await service.reconcileTerminalState(exportIdentity(job), () =>
      Promise.resolve(
        terminalState(job, {
          status: "completed",
          artifactUrl: `/pdfs/${job.jobId}.pdf`,
          checksum: "sha-256",
        }),
      ),
    );

    expect(applied).toBe(true);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({
      status: "completed",
      artifactUrl: `/pdfs/${job.jobId}.pdf`,
      checksum: "sha-256",
    });
  });

  it("skips the write when the job is no longer terminal inside the lock", async () => {
    // The captured "failed" is stale the moment an admin retry requeues the
    // job; the loader returning null is how a revived attempt stays alive.
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);

    const applied = await service.reconcileTerminalState(exportIdentity(job), () =>
      Promise.resolve(null),
    );

    expect(applied).toBe(false);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued" });
  });

  it("never regresses a completed export and never consults the queue for it", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);
    await service.markExportCompleted(job.jobId, job.generation, {
      artifactUrl: `/pdfs/${job.jobId}.pdf`,
      checksum: "sha-256",
    });
    const loadCurrent = vi
      .fn()
      .mockResolvedValue(terminalState(job, { status: "failed", error: "late failure" }));

    const applied = await service.reconcileTerminalState(exportIdentity(job), loadCurrent);

    expect(applied).toBe(false);
    expect(loadCurrent).not.toHaveBeenCalled();
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "completed", checksum: "sha-256" });
  });

  it("returns false for a missing export row without consulting the queue", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const loadCurrent = vi.fn();
    const missingId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

    const applied = await service.reconcileTerminalState(
      {
        jobId: missingId,
        reportId,
        requestedBy: requesterSession.userId,
        generation: 1,
      },
      loadCurrent,
    );

    expect(applied).toBe(false);
    expect(loadCurrent).not.toHaveBeenCalled();
  });

  it("rejects a terminal state whose identity mismatches the durable row", async () => {
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);

    const applied = await service.reconcileTerminalState(exportIdentity(job), () =>
      Promise.resolve(
        terminalState(job, {
          status: "failed",
          error: "browser crashed",
          reportId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        }),
      ),
    );

    expect(applied).toBe(false);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued" });
  });

  it("performs no terminal write when a fresh payload mismatches the durable binding", async () => {
    // Composed delayed-callback regression: the failure event claims identity
    // A, but the queue job re-read under the row lock now carries payload B.
    // The state's own identity is checked against the claimed one, so the
    // write is declined before any lifecycle field changes.
    const service = createPdfExportService(createRepository(publishedReport));
    const job = await service.requestPdfExport(reportId, requesterSession);

    const applied = await service.reconcileTerminalState(exportIdentity(job), () =>
      Promise.resolve(
        terminalState(job, {
          status: "failed",
          error: "failure from the rebound payload",
          reportId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          requestedBy: "00000000-0000-4000-8000-00000000bbbb",
        }),
      ),
    );

    expect(applied).toBe(false);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({
      status: "queued",
      artifactUrl: null,
      checksum: null,
    });
  });
});

describe("requestPdfExport initial dispatch", () => {
  it("creates the row pending at generation 1 and issues the queue add while holding the row lock", async () => {
    const events: string[] = [];
    const queue = {
      enqueue: vi.fn(() => {
        events.push("queue:add");
        return Promise.resolve();
      }),
    };
    const service = createPdfExportService(
      createRepository(publishedReport, { events }),
      undefined,
      { queue },
    );

    const job = await service.requestPdfExport(reportId, requesterSession);

    expect(job.status).toBe("queued");
    expect(job.generation).toBe(1);
    expect(queue.enqueue).toHaveBeenCalledExactlyOnceWith(
      {
        reportId,
        jobId: job.jobId,
        generation: 1,
        requestedBy: requesterSession.userId,
        locale: "ru",
      },
      {},
    );
    // The generation-scoped add is issued inside the export row lock, so
    // dispatch serializes against quarantine on the same lane. An add issued
    // after the lock released would read [... "lock:release", "queue:add"].
    expect(events).toEqual(["lock:acquire", "queue:add", "lock:release"]);
  });

  it("performs no queue add when a concurrent quarantine commits before the dispatch lock", async () => {
    const events: string[] = [];
    const repository = createRepository(publishedReport, { events });
    const baseCreateExportJob = repository.createExportJob.bind(repository);
    vi.spyOn(repository, "createExportJob").mockImplementation(async (job, request) => {
      const created = await baseCreateExportJob(job, request);
      // A concurrent quarantine committed while the dispatcher was still on
      // its way to the row lock: pending(1) -> recovery_required(1).
      // Callback signature is fixed by the faked API; only the second argument is used.
      await repository.runLockedExportJob(job.jobId, (_row, writes) =>
        writes.markRecoveryRequired(job.generation),
      );
      return created;
    });
    const queue = { enqueue: vi.fn() };
    const recordRequest = vi.fn();
    const service = createPdfExportService(repository, undefined, {
      queue,
      telemetry: {
        captureJobContext: () => ({}),
        recordRequest,
      },
    });

    const job = await service.requestPdfExport(reportId, requesterSession);

    // The locked re-verification sees the quarantined row and the dispatch
    // aborts: no add, no request metric, no compensating write — the
    // committed recovery_required row is left for the recovery surface.
    expect(job.generation).toBe(1);
    expect(queue.enqueue).not.toHaveBeenCalled();
    expect(recordRequest).not.toHaveBeenCalled();
    expect(events).toEqual(["lock:acquire", "lock:release", "lock:acquire", "lock:release"]);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "recovery_required", generation: 1 });
  });

  it("keeps the row pending when a later lock holder observes the dispatched generation job", async () => {
    const enqueued: PdfExportEnqueueInput[] = [];
    const queue = {
      enqueue: (input: PdfExportEnqueueInput) => {
        enqueued.push(input);
        return Promise.resolve();
      },
    };
    const repository = createRepository(publishedReport);
    const service = createPdfExportService(repository, undefined, { queue });

    const job = await service.requestPdfExport(reportId, requesterSession);

    // Dispatch committed first: a quarantine acquiring the row lock
    // afterwards probes the generation-scoped queue job — the real scan calls
    // queue.getJob(`${jobId}-g${generation}`) — and must observe it. Here the
    // captured payload is the queue state that probe reads.
    const probeSawJob = await repository.runLockedExportJob(job.jobId, async (row, writes) => {
      if (row?.status !== "queued" || row.generation !== 1) {
        return false;
      }
      const lockedRow = row;
      const dispatched = enqueued.some(
        (entry) => entry.jobId === lockedRow.jobId && entry.generation === lockedRow.generation,
      );
      if (!dispatched) {
        await writes.markRecoveryRequired(lockedRow.generation);
      }
      return dispatched;
    });

    expect(probeSawJob).toBe(true);
    await expect(
      service.getPdfExportStatus(job.jobId, requesterSession.userId),
    ).resolves.toMatchObject({ status: "queued", generation: 1 });
  });

  it("enqueues the explicit English locale when requested", async () => {
    const queue = { enqueue: vi.fn().mockResolvedValue(undefined) };
    const service = createPdfExportService(createRepository(publishedReport), undefined, { queue });

    const job = await service.requestPdfExport(reportId, requesterSession, {
      requestedByRole: "head",
      locale: "en",
    });

    expect(queue.enqueue).toHaveBeenCalledExactlyOnceWith(
      {
        reportId,
        jobId: job.jobId,
        generation: 1,
        requestedBy: requesterSession.userId,
        locale: "en",
      },
      {},
    );
  });
});
