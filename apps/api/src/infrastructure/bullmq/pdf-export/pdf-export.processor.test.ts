import { AUTH_COOKIE_NAME, LOCALE_COOKIE, pdfExportJobSchema } from "@weeklyreport/shared";
import type { Job, Queue } from "bullmq";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type AppLogger, createNullLogger } from "../../../lib/logger/logger.js";
import type {
  PdfExportJobRecord,
  PdfExportRepository,
  PdfRenderer,
} from "../../../modules/pdf-export/index.js";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { NOOP_PDF_EXPORT_TELEMETRY } from "../../../test-utils/pdf-export.js";

// Mock factories use vi.fn() inline (no outer variable references) because
// vi.mock is hoisted before variable declarations.

vi.mock("@nestjs/common", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@nestjs/common")>()),
  Injectable: () => (target: unknown) => target,
}));

// Mock bullmq Worker so no Redis connection is attempted. The error class is
// still the processor's public terminal-rejection signal.
vi.mock("bullmq", () => ({
  UnrecoverableError: class UnrecoverableError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "UnrecoverableError";
    }
  },
  Worker: class {
    static readonly instances: {
      handlers: Record<string, (...args: never[]) => void>;
    }[] = [];

    handlers: Record<string, (...args: never[]) => void> = {};

    constructor() {
      (
        this.constructor as typeof import("bullmq").Worker & {
          instances: {
            handlers: Record<string, (...args: never[]) => void>;
          }[];
        }
      ).instances.push(this);
    }

    on(event: string, handler: (...args: never[]) => void) {
      this.handlers[event] = handler;
    }

    close() {
      return Promise.resolve();
    }
  },
}));

// Mock the service (and its transitive @weeklyreport/shared dependency)
vi.mock("../../../modules/pdf-export/index.js", () => ({
  PDF_RENDERER: Symbol("PdfRenderer"),
  PdfExportService: class {
    markExportCompleted = vi.fn();
    markExportFailed = vi.fn();
    reconcileTerminalState = vi.fn();
    assertPdfExportJobIdentity = vi.fn();
    signPdfExportToken = vi.fn().mockReturnValue("fresh-jwt");
    buildAuthCookies = vi.fn().mockReturnValue([
      {
        name: AUTH_COOKIE_NAME,
        value: "fake-jwt",
        domain: "localhost",
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
  },
}));

import { UnrecoverableError } from "bullmq";

import type { EnvConfig } from "../../config/env.schema";
import {
  type PdfExportJobData,
  type ProcessorTestSeam,
  STUB_ENV,
} from "./pdf-export.processor.fixtures.js";
import {
  type PdfArtifactAttempt,
  type PdfArtifactStore,
  PdfExportProcessor as ProductionPdfExportProcessor,
} from "./pdf-export.processor.js";
import type { QueueRegistry } from "./queue-registry.js";

function createMockArtifactStore(checksum = "abc123hash") {
  const attempt: PdfArtifactAttempt = {
    tempPath: "artifact-test-temp/.job-1-g1.attempt.pdf.tmp",
    canonicalPath: "artifact-test-temp/job-1-g1.pdf",
  };
  return {
    createAttempt: vi.fn().mockResolvedValue(attempt),
    publishAndHash: vi.fn().mockResolvedValue(checksum),
    cleanupAttempt: vi.fn().mockResolvedValue(undefined),
  } satisfies PdfArtifactStore;
}

// The renderer is the HTTP-boundary port: the processor hands it the print
// URL, the job-scoped credential, and the trace id, then persists whatever
// validated bytes it returns.
function createMockRenderer(): PdfRenderer & {
  render: ReturnType<typeof vi.fn>;
} {
  return {
    render: vi.fn().mockResolvedValue(Buffer.from("pdf-bytes")),
  };
}

class PdfExportProcessor extends ProductionPdfExportProcessor {
  private readonly artifactStore: PdfArtifactStore;

  constructor(
    service: ConstructorParameters<typeof ProductionPdfExportProcessor>[0],
    renderer: ConstructorParameters<typeof ProductionPdfExportProcessor>[1],
    env: EnvConfig,
    logger: AppLogger = createNullLogger(),
    artifactStore: PdfArtifactStore = createMockArtifactStore(),
    queues: Pick<QueueRegistry, "get"> = queuesWith(undefined).registry,
  ) {
    super(service, renderer, env, logger, null, queues);
    this.artifactStore = artifactStore;
  }

  protected override createArtifactStore(): PdfArtifactStore {
    return this.artifactStore;
  }
}

function createMockPdfExportService() {
  return {
    markExportCompleted: vi.fn().mockResolvedValue(undefined),
    markExportFailed: vi.fn().mockResolvedValue(undefined),
    reconcileTerminalState: vi.fn().mockResolvedValue(true),
    assertPdfExportJobIdentity: vi.fn().mockResolvedValue(undefined),
    // The processor mints the short-lived render JWT at execution time and
    // hands the resulting job-scoped cookie to the renderer.
    signPdfExportToken: vi.fn().mockReturnValue("fresh-jwt"),
    buildAuthCookies: vi.fn().mockReturnValue([
      {
        name: AUTH_COOKIE_NAME,
        value: "fake-jwt",
        domain: "localhost",
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]),
  };
}

function createMockJob(
  input: Omit<PdfExportJobData, "generation"> & { generation?: unknown },
  attemptsMade = 0,
  attempts = 1,
  options: {
    state?: Awaited<ReturnType<Job["getState"]>>;
    failedReason?: string;
    queueJobId?: string | undefined;
  } = {},
): Job<PdfExportJobData> {
  // No generation argument models the valid legacy test fixture default;
  // an explicit `generation: undefined` stays malformed instead of being
  // silently repaired by the helper.
  const data = ("generation" in input ? input : { ...input, generation: 1 }) as PdfExportJobData;
  return {
    id: "queueJobId" in options ? options.queueJobId : `${data.jobId}-g${data.generation}`,
    data,
    attemptsMade,
    opts: { attempts },
    failedReason: options.failedReason,
    getState: vi.fn().mockResolvedValue(options.state ?? "failed"),
  } as unknown as Job<PdfExportJobData>;
}

// The queue handle the delayed-failure loader re-reads inside the export row
// lock: `current` is the job a fresh getJob returns — which may be a newer
// attempt than the one the failed event was captured from.
function queuesWith(current: Job<unknown> | undefined) {
  const queue = {
    getJob: vi.fn().mockResolvedValue(current),
  } as unknown as Queue;
  const registry = {
    get: () => queue,
  } satisfies Pick<QueueRegistry, "get">;
  return { registry, queue };
}

describe("PdfExportProcessor.processJob", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("delegates capture to the renderer with the print URL, job-scoped cookies, and job-id trace", async () => {
    const renderer = createMockRenderer();
    const mockService = createMockPdfExportService();
    const processor = new PdfExportProcessor(mockService as never, renderer, STUB_ENV);
    const job = createMockJob({
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    });

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(mockService.assertPdfExportJobIdentity).toHaveBeenCalledExactlyOnceWith(
      "job-1",
      "report-1",
      "user-1",
      1,
    );

    // Print route lives at /print/[id] (top-level, outside the (app) route
    // group) so the print viewport doesn't inherit NavBar/DEV switcher chrome.
    expect(renderer.render).toHaveBeenCalledExactlyOnceWith({
      url: "http://localhost:3000/print/report-1?jobId=job-1",
      cookies: [
        {
          name: AUTH_COOKIE_NAME,
          value: "fake-jwt",
          domain: "localhost",
          path: "/",
          httpOnly: true,
          sameSite: "Lax",
        },
      ],
      traceId: "job-1",
    });
  });

  it("fails closed when queue identity does not match the persisted job", async () => {
    const renderer = createMockRenderer();
    const mockService = createMockPdfExportService();
    mockService.assertPdfExportJobIdentity.mockRejectedValueOnce(
      new Error("PDF export job job-1 was not found."),
    );
    const processor = new PdfExportProcessor(mockService as never, renderer, STUB_ENV);
    const job = createMockJob({
      reportId: "wrong-report",
      jobId: "job-1",
      requestedBy: "user-1",
    });

    await expect((processor as unknown as ProcessorTestSeam).processJob(job)).rejects.toThrow(
      "PDF export job job-1 was not found.",
    );
    expect(mockService.assertPdfExportJobIdentity).toHaveBeenCalledWith(
      "job-1",
      "wrong-report",
      "user-1",
      1,
    );
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", undefined],
    ["zero", 0],
    ["negative", -1],
    ["fractional", 1.5],
    ["a string", "2"],
    ["NaN", Number.NaN],
  ] as const)(
    "rejects a %s generation before the worker reads durable state or renders",
    async (_label, generation) => {
      const renderer = createMockRenderer();
      const mockService = createMockPdfExportService();
      const artifactStore = createMockArtifactStore();
      const processor = new PdfExportProcessor(
        mockService as never,
        renderer,
        STUB_ENV,
        createNullLogger(),
        artifactStore,
      );
      const job = createMockJob({
        reportId: "report-1",
        jobId: "job-1",
        requestedBy: "user-1",
        generation,
      });

      await expect((processor as unknown as ProcessorTestSeam).processJob(job)).rejects.toThrow(
        UnrecoverableError,
      );

      expect(mockService.assertPdfExportJobIdentity).not.toHaveBeenCalled();
      expect(mockService.signPdfExportToken).not.toHaveBeenCalled();
      expect(renderer.render).not.toHaveBeenCalled();
      expect(artifactStore.createAttempt).not.toHaveBeenCalled();
      expect(mockService.markExportCompleted).not.toHaveBeenCalled();
      expect(mockService.markExportFailed).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["job-1", "a legacy bare id"],
    ["job-1-g9", "another generation's id"],
    ["other-job", "a foreign job's id"],
    [undefined, "a missing id"],
  ] as const)(
    "rejects queue id %s (%s) before the worker reads durable state or renders",
    async (queueJobId, _label) => {
      const renderer = createMockRenderer();
      const mockService = createMockPdfExportService();
      const artifactStore = createMockArtifactStore();
      const processor = new PdfExportProcessor(
        mockService as never,
        renderer,
        STUB_ENV,
        createNullLogger(),
        artifactStore,
      );
      const job = createMockJob(
        {
          reportId: "report-1",
          jobId: "job-1",
          requestedBy: "user-1",
          generation: 1,
        },
        0,
        1,
        { queueJobId },
      );

      await expect((processor as unknown as ProcessorTestSeam).processJob(job)).rejects.toThrow(
        UnrecoverableError,
      );

      expect(mockService.assertPdfExportJobIdentity).not.toHaveBeenCalled();
      expect(mockService.signPdfExportToken).not.toHaveBeenCalled();
      expect(renderer.render).not.toHaveBeenCalled();
      expect(artifactStore.createAttempt).not.toHaveBeenCalled();
      expect(mockService.markExportCompleted).not.toHaveBeenCalled();
      expect(mockService.markExportFailed).not.toHaveBeenCalled();
      expect(mockService.reconcileTerminalState).not.toHaveBeenCalled();
    },
  );

  it("rejects a stale payload generation against the real durable-identity gate before rendering", async () => {
    const { PdfExportService: RealPdfExportService } = await vi.importActual<
      typeof import("../../../modules/pdf-export/pdf-export-2/pdf-export.service.js")
    >("../../../modules/pdf-export/pdf-export-2/pdf-export.service.js");
    const jobId = "759b2767-0f86-41e2-b025-49730ca010e4";
    const reportId = "659b2767-0f86-41e2-b025-49730ca010e4";
    const requestedBy = "00000000-0000-4000-8000-00000000aaaa";
    const durableJob: PdfExportJobRecord = {
      ...pdfExportJobSchema.parse({
        jobId,
        reportId,
        status: "queued",
        generation: 2,
        requestedAt: new Date("2026-06-09T00:00:00Z"),
        completedAt: null,
        checksum: null,
        templateVersion: "phase-2-pdf-v1",
        artifactUrl: null,
      }),
      requestedBy,
      locale: "ru",
    };
    const repository = {
      getExportJob: vi.fn().mockResolvedValue(durableJob),
    } as unknown as PdfExportRepository;
    const service = new RealPdfExportService(
      repository,
      createNullLogger(),
      { enqueue: () => Promise.resolve() },
      NOOP_PDF_EXPORT_TELEMETRY,
      {
        PDF_BASE_URL: "http://localhost:3000",
        PDF_EXPORT_JWT_SECRET: "test-pdf-export-secret-at-least-32-chars",
      },
    );
    const signToken = vi.spyOn(service, "signPdfExportToken");
    const renderer = createMockRenderer();
    const artifactStore = createMockArtifactStore();
    const processor = new PdfExportProcessor(
      service,
      renderer,
      STUB_ENV,
      createNullLogger(),
      artifactStore,
    );
    const staleJob = createMockJob({
      reportId,
      jobId,
      requestedBy,
      generation: 1,
    });

    await expect((processor as unknown as ProcessorTestSeam).processJob(staleJob)).rejects.toThrow(
      `PDF export job ${jobId} was not found.`,
    );

    expect(repository.getExportJob).toHaveBeenCalledExactlyOnceWith(jobId);
    expect(signToken).not.toHaveBeenCalled();
    expect(renderer.render).not.toHaveBeenCalled();
    expect(artifactStore.createAttempt).not.toHaveBeenCalled();
  });

  it("mints a fresh render token at execution time and never reads one from job data", async () => {
    // The durable payload carries only identifiers; the worker signs a fresh
    // short-lived token from them and feeds exactly that token into the
    // credential cookie the renderer scopes to the print origin.
    const renderer = createMockRenderer();
    const mockService = createMockPdfExportService();
    const processor = new PdfExportProcessor(mockService as never, renderer, STUB_ENV);
    const job = createMockJob({
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    });

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(mockService.signPdfExportToken).toHaveBeenCalledExactlyOnceWith(
      "report-1",
      "job-1",
      "user-1",
    );
    expect(mockService.buildAuthCookies).toHaveBeenCalledWith("fresh-jwt", "ru");
  });

  it.each([
    ["explicit en locale", "en" as const, "en" as const],
    ["legacy payload without locale", undefined, "ru" as const],
  ])("forwards the expected print locale cookie for %s", async (_label, jobLocale, expected) => {
    const { PdfExportService: RealPdfExportService } = await vi.importActual<
      typeof import("../../../modules/pdf-export/pdf-export-2/pdf-export.service.js")
    >("../../../modules/pdf-export/pdf-export-2/pdf-export.service.js");
    const jobId = "759b2767-0f86-41e2-b025-49730ca010e4";
    const reportId = "659b2767-0f86-41e2-b025-49730ca010e4";
    const requestedBy = "00000000-0000-4000-8000-00000000aaaa";
    const durableJob: PdfExportJobRecord = {
      ...pdfExportJobSchema.parse({
        jobId,
        reportId,
        status: "queued",
        generation: 1,
        requestedAt: new Date("2026-06-09T00:00:00Z"),
        completedAt: null,
        checksum: null,
        templateVersion: "phase-2-pdf-v1",
        artifactUrl: null,
      }),
      requestedBy,
      locale: expected,
    };
    const repository = {
      getExportJob: vi.fn().mockResolvedValue(durableJob),
      saveExportJob: vi.fn().mockResolvedValue(durableJob),
    } as unknown as PdfExportRepository;
    const service = new RealPdfExportService(
      repository,
      createNullLogger(),
      { enqueue: () => Promise.resolve() },
      NOOP_PDF_EXPORT_TELEMETRY,
      {
        PDF_BASE_URL: "http://localhost:3000",
        PDF_EXPORT_JWT_SECRET: "test-pdf-export-secret-at-least-32-chars",
      },
    );
    const renderer = createMockRenderer();
    const processor = new PdfExportProcessor(
      service,
      renderer,
      STUB_ENV,
      createNullLogger(),
      createMockArtifactStore(),
    );

    await (processor as unknown as ProcessorTestSeam).processJob(
      createMockJob({
        reportId,
        jobId,
        requestedBy,
        generation: 1,
        ...(jobLocale === undefined ? {} : { locale: jobLocale }),
      }),
    );

    expect(renderer.render).toHaveBeenCalledWith(
      expect.objectContaining({
        cookies: expect.arrayContaining([
          expect.objectContaining({ name: AUTH_COOKIE_NAME, httpOnly: true }),
          expect.objectContaining({
            name: LOCALE_COOKIE,
            value: expected,
            domain: "localhost",
            path: "/",
          }),
        ]) as unknown,
      }),
    );
  });

  it("rejects queue payloads carrying an unsupported locale unrecoverably", async () => {
    const renderer = createMockRenderer();
    const mockService = createMockPdfExportService();
    const processor = new PdfExportProcessor(mockService as never, renderer, STUB_ENV);
    const job = createMockJob({
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
      locale: "de" as never,
    });

    await expect(
      (processor as unknown as ProcessorTestSeam).processJob(job),
    ).rejects.toBeInstanceOf(UnrecoverableError);
    expect(mockService.assertPdfExportJobIdentity).not.toHaveBeenCalled();
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it("marks export completed with correct args", async () => {
    const renderer = createMockRenderer();
    const mockService = createMockPdfExportService();
    const artifactStore = createMockArtifactStore();
    const processor = new PdfExportProcessor(
      mockService as never,
      renderer,
      STUB_ENV,
      createNullLogger(),
      artifactStore,
    );
    const job = createMockJob({
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    });

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(mockService.markExportCompleted).toHaveBeenCalledWith(
      "job-1",
      1,
      "/pdfs/job-1.pdf",
      "abc123hash",
    );
    expect(artifactStore.createAttempt).toHaveBeenCalledWith(
      expect.stringMatching(/storage\/pdfs-test$/),
      "job-1",
      1,
      Buffer.from("pdf-bytes"),
    );
    expect(artifactStore.publishAndHash).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalPath: "artifact-test-temp/job-1-g1.pdf",
      }),
    );
    expect(artifactStore.cleanupAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        tempPath: "artifact-test-temp/.job-1-g1.attempt.pdf.tmp",
      }),
    );
  });

  it("emits a per-step duration log for the renderer call", async () => {
    const renderer = createMockRenderer();
    const infoSpy = vi.fn<AppLogger["info"]>();
    const logger: AppLogger = {
      debug: vi.fn(),
      info: infoSpy,
      warn: vi.fn(),
      error: vi.fn(),
      child: () => logger,
    };
    const mockService = createMockPdfExportService();
    const processor = new PdfExportProcessor(mockService as never, renderer, STUB_ENV, logger);
    const job = createMockJob({
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    });

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    const renderContext = expectDefined(
      infoSpy.mock.calls.find(
        ([message, context]) =>
          message === "pdf-export step complete" && context?.step === "renderer.render",
      )?.[1],
    );
    expect(renderContext).toMatchObject({
      jobId: "job-1",
      step: "renderer.render",
    });
    expect(typeof renderContext.durationMs).toBe("number");
  });
});
