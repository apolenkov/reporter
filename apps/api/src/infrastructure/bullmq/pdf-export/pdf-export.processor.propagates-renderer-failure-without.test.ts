import { AUTH_COOKIE_NAME } from "@weeklyreport/shared";
import type { Job, Queue } from "bullmq";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type AppLogger, createNullLogger } from "../../../lib/logger/logger.js";
import type { PdfRenderer } from "../../../modules/pdf-export/index.js";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { silenceStderr } from "../../../test-utils/prisma-test-helper/silence-logs";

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
    getPdfRenderPeriod = vi.fn();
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

import { Worker } from "bullmq";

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
    getPdfRenderPeriod: vi.fn().mockResolvedValue({
      periodStart: new Date("2026-12-21T00:00:00.000Z"),
      periodEnd: new Date("2026-12-27T23:59:59.000Z"),
    }),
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

  it("propagates a renderer failure without persisting an artifact", async () => {
    silenceStderr();
    // A spinner/error/never-ready page surfaces as a renderer rejection — the
    // worker stores no artifact and lets the job failure reconcile normally.
    const renderer = createMockRenderer();
    renderer.render.mockRejectedValue(new Error("renderer answered 503"));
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

    await expect((processor as unknown as ProcessorTestSeam).processJob(job)).rejects.toThrow(
      "renderer answered 503",
    );

    expect(artifactStore.createAttempt).not.toHaveBeenCalled();
    expect(mockService.markExportCompleted).not.toHaveBeenCalled();
  });

  it("propagates an unrecoverable renderer rejection unchanged", async () => {
    silenceStderr();
    // UnrecoverableError (a direct 403 at the renderer boundary) must reach
    // BullMQ unwrapped so the attempt is terminal without consuming retries.
    class UnrecoverableError extends Error {}
    const renderer = createMockRenderer();
    renderer.render.mockRejectedValue(new UnrecoverableError("renderer answered 403"));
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

    await expect((processor as unknown as ProcessorTestSeam).processJob(job)).rejects.toThrow(
      UnrecoverableError,
    );

    expect(artifactStore.createAttempt).not.toHaveBeenCalled();
    expect(mockService.markExportCompleted).not.toHaveBeenCalled();
  });

  it("cleans up the attempt when completion persistence fails", async () => {
    const renderer = createMockRenderer();
    const mockService = createMockPdfExportService();
    const artifactStore = createMockArtifactStore();
    mockService.markExportCompleted.mockRejectedValue(new Error("database unavailable"));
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

    await expect((processor as unknown as ProcessorTestSeam).processJob(job)).rejects.toThrow(
      "database unavailable",
    );

    expect(artifactStore.createAttempt).toHaveBeenCalledOnce();
    expect(artifactStore.cleanupAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        tempPath: "artifact-test-temp/.job-1-g1.attempt.pdf.tmp",
      }),
    );
  });
});

describe("PdfExportProcessor.onModuleInit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (
      Worker as unknown as {
        instances: {
          handlers: Record<string, (...args: never[]) => void>;
        }[];
      }
    ).instances = [];
  });

  it("marks the DB export job failed only when the queue re-read is terminal", async () => {
    const jobData = {
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    };
    // Every failed event reconciles through the loader: the re-read inside
    // the row lock decides terminality. An intermediate failure re-reads the
    // job as re-queued ("waiting"), so no terminal write happens.
    const current = createMockJob(jobData, 3, 3, { state: "waiting" });
    const { registry, queue } = queuesWith(current);
    const mockService = createMockPdfExportService();
    const processor = new PdfExportProcessor(
      mockService as never,
      createMockRenderer(),
      STUB_ENV,
      createNullLogger(),
      createMockArtifactStore(),
      registry,
    );

    processor.onModuleInit();

    const instances = (
      Worker as unknown as {
        instances: {
          handlers: Record<string, (...args: never[]) => void>;
        }[];
      }
    ).instances;
    const failedHandler = instances.at(-1)?.handlers.failed;
    expect(failedHandler).toBeTypeOf("function");

    // BullMQ increments attemptsMade before emitting `failed`, so for
    // attempts=3 the penultimate failure reports attemptsMade=2 — a third
    // attempt is still queued, and the re-read observes "waiting".
    failedHandler?.(createMockJob(jobData, 2, 3) as never, new Error("renderer missing") as never);

    await vi.waitFor(() => {
      expect(mockService.reconcileTerminalState).toHaveBeenCalledWith(
        {
          jobId: "job-1",
          reportId: "report-1",
          requestedBy: "user-1",
          generation: 1,
        },
        expect.any(Function),
      );
    });
    const intermediateLoad = expectDefined(
      mockService.reconcileTerminalState.mock.calls[0]?.[1],
    ) as () => Promise<unknown>;
    await expect(intermediateLoad()).resolves.toBeNull();
    expect(mockService.markExportCompleted).not.toHaveBeenCalled();

    // The true terminal failure re-reads the job as "failed", carrying the
    // current attempt's own failedReason.
    current.getState = vi.fn().mockResolvedValue("failed");
    current.failedReason = "renderer missing";
    failedHandler?.(createMockJob(jobData, 3, 3) as never, new Error("renderer missing") as never);

    await vi.waitFor(() => {
      expect(mockService.reconcileTerminalState).toHaveBeenCalledTimes(2);
    });
    const loadCurrent = expectDefined(
      mockService.reconcileTerminalState.mock.calls[1]?.[1],
    ) as () => Promise<unknown>;
    await expect(loadCurrent()).resolves.toEqual({
      jobId: "job-1",
      reportId: "report-1",
      requestedBy: "user-1",
      generation: 1,
      status: "failed",
      error: "renderer missing",
    });
    expect(queue.getJob).toHaveBeenCalledWith("job-1-g1");
  });

  it("terminalizes an unrecoverable failure with attempts remaining", async () => {
    const jobData = {
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    };
    // A BullMQ UnrecoverableError marks the job failed while retry attempts
    // are still left: the loader must not gate on attemptsMade — the queue
    // re-read showing "failed" is what makes the event terminal.
    const current = createMockJob(jobData, 1, 3, {
      state: "failed",
      failedReason: "renderer answered 403",
    });
    const { registry, queue } = queuesWith(current);
    const mockService = createMockPdfExportService();
    const processor = new PdfExportProcessor(
      mockService as never,
      createMockRenderer(),
      STUB_ENV,
      createNullLogger(),
      createMockArtifactStore(),
      registry,
    );
    processor.onModuleInit();
    const instances = (
      Worker as unknown as {
        instances: { handlers: Record<string, (...args: never[]) => void> }[];
      }
    ).instances;
    const failedHandler = instances.at(-1)?.handlers.failed;

    failedHandler?.(
      createMockJob(jobData, 1, 3) as never,
      new Error("renderer answered 403") as never,
    );

    await vi.waitFor(() => {
      expect(mockService.reconcileTerminalState).toHaveBeenCalledWith(
        {
          jobId: "job-1",
          reportId: "report-1",
          requestedBy: "user-1",
          generation: 1,
        },
        expect.any(Function),
      );
    });
    const loadCurrent = expectDefined(
      mockService.reconcileTerminalState.mock.calls[0]?.[1],
    ) as () => Promise<unknown>;
    await expect(loadCurrent()).resolves.toEqual({
      jobId: "job-1",
      reportId: "report-1",
      requestedBy: "user-1",
      generation: 1,
      status: "failed",
      error: "renderer answered 403",
    });
    expect(queue.getJob).toHaveBeenCalledWith("job-1-g1");
  });

  it("cannot terminalize a revived attempt with a failure captured before the row lock", async () => {
    const jobData = {
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    };
    // The failed event fired on the terminal attempt, but an admin retry
    // requeued the job before the durable row lock was acquired — the loader
    // must observe the current "waiting", not the captured "failed".
    const { registry, queue } = queuesWith(createMockJob(jobData, 4, 4, { state: "waiting" }));
    const mockService = createMockPdfExportService();
    const processor = new PdfExportProcessor(
      mockService as never,
      createMockRenderer(),
      STUB_ENV,
      createNullLogger(),
      createMockArtifactStore(),
      registry,
    );
    processor.onModuleInit();
    const instances = (
      Worker as unknown as {
        instances: { handlers: Record<string, (...args: never[]) => void> }[];
      }
    ).instances;
    const failedHandler = instances.at(-1)?.handlers.failed;

    failedHandler?.(
      createMockJob(jobData, 3, 3, {
        state: "failed",
        failedReason: "attempt-A crashed",
      }) as never,
      new Error("attempt-A crashed") as never,
    );

    await vi.waitFor(() => {
      expect(mockService.reconcileTerminalState).toHaveBeenCalledWith(
        {
          jobId: "job-1",
          reportId: "report-1",
          requestedBy: "user-1",
          generation: 1,
        },
        expect.any(Function),
      );
    });
    const loadCurrent = expectDefined(
      mockService.reconcileTerminalState.mock.calls[0]?.[1],
    ) as () => Promise<unknown>;
    await expect(loadCurrent()).resolves.toBeNull();
    expect(queue.getJob).toHaveBeenCalledWith("job-1-g1");
  });
});
