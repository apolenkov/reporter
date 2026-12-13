import { AUTH_COOKIE_NAME } from "@weeklyreport/shared";
import type { Job, Queue } from "bullmq";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type AppLogger, createNullLogger } from "../../lib/logger.js";
import type { PdfRenderer } from "../../modules/pdf-export/index.js";
import { expectDefined } from "../../test-utils/expect-defined.js";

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
vi.mock("../../modules/pdf-export/index.js", () => ({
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

import { Worker } from "bullmq";

import type { EnvConfig } from "../config/env.schema";
import {
  type PdfExportJobData,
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
  const data = (
    "generation" in input ? input : { ...input, generation: 1 }
  ) as PdfExportJobData;
  return {
    id:
      "queueJobId" in options
        ? options.queueJobId
        : `${data.jobId}-g${data.generation}`,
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

  it("records the current attempt's failedReason, not a stale event's, when a retried job failed again", async () => {
    const jobData = {
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    };
    // Attempt A's failed event is still in flight; an admin retry requeued
    // the job and attempt B already failed. Inside the row lock the durable
    // row must adopt B's payload identity and failedReason — never A's
    // captured error, which the pending-only CAS would otherwise freeze.
    const { registry, queue } = queuesWith(
      createMockJob(jobData, 4, 4, {
        state: "failed",
        failedReason: "attempt-B exploded",
      }),
    );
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
    await expect(loadCurrent()).resolves.toEqual({
      jobId: "job-1",
      reportId: "report-1",
      requestedBy: "user-1",
      generation: 1,
      status: "failed",
      error: "attempt-B exploded",
    });
    expect(queue.getJob).toHaveBeenCalledWith("job-1-g1");
  });

  it("hands the service the current job's payload, so a rebound payload is declined", async () => {
    const staleJobData = {
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    };
    // The job now bound to this id carries a different payload — rebound or
    // tampered. The loader surfaces the CURRENT payload instead of the stale
    // event's, so the service's state-vs-identity check declines the write.
    const { registry, queue } = queuesWith(
      createMockJob(
        { reportId: "other-report", jobId: "job-1", requestedBy: "user-1" },
        4,
        4,
        { state: "failed", failedReason: "attempt-B exploded" },
      ),
    );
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
      createMockJob(staleJobData, 3, 3) as never,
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
    await expect(loadCurrent()).resolves.toEqual({
      jobId: "job-1",
      reportId: "other-report",
      requestedBy: "user-1",
      generation: 1,
      status: "failed",
      error: "attempt-B exploded",
    });
    expect(queue.getJob).toHaveBeenCalledWith("job-1-g1");
  });

  it.each([
    ["other-job", "a foreign queue id"],
    [undefined, "a missing queue id"],
  ] as const)(
    "rejects a failed event with BullMQ id %s (%s)",
    (queueJobId, _label) => {
      const mockService = createMockPdfExportService();
      const processor = new PdfExportProcessor(
        mockService as never,
        createMockRenderer(),
        STUB_ENV,
      );
      processor.onModuleInit();
      const instances = (
        Worker as unknown as {
          instances: { handlers: Record<string, (...args: never[]) => void> }[];
        }
      ).instances;
      const failedHandler = instances.at(-1)?.handlers.failed;
      const jobData = {
        reportId: "report-1",
        jobId: "job-1",
        requestedBy: "user-1",
        generation: 1,
      };

      failedHandler?.(
        createMockJob(jobData, 3, 3, { queueJobId }) as never,
        new Error("bad") as never,
      );

      expect(mockService.reconcileTerminalState).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["missing", undefined],
    ["zero", 0],
    ["negative", -1],
    ["fractional", 1.5],
    ["a string", "2"],
    ["NaN", Number.NaN],
  ] as const)(
    "rejects a failed event with a %s payload generation",
    (_label, generation) => {
      const mockService = createMockPdfExportService();
      const processor = new PdfExportProcessor(
        mockService as never,
        createMockRenderer(),
        STUB_ENV,
      );
      processor.onModuleInit();
      const instances = (
        Worker as unknown as {
          instances: { handlers: Record<string, (...args: never[]) => void> }[];
        }
      ).instances;
      const failedHandler = instances.at(-1)?.handlers.failed;

      failedHandler?.(
        createMockJob(
          {
            reportId: "report-1",
            jobId: "job-1",
            requestedBy: "user-1",
            generation,
          },
          3,
          3,
        ) as never,
        new Error("bad") as never,
      );

      expect(mockService.reconcileTerminalState).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a foreign queue id", "other-job"],
    ["a missing queue id", undefined],
  ] as const)(
    "declines the in-lock queue re-read with %s",
    async (_label, currentQueueJobId) => {
      const jobData = {
        reportId: "report-1",
        jobId: "job-1",
        requestedBy: "user-1",
        generation: 1,
      };
      const { registry, queue } = queuesWith(
        createMockJob(jobData, 4, 4, {
          state: "failed",
          failedReason: "attempt-B exploded",
          queueJobId: currentQueueJobId,
        }),
      );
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
        createMockJob(jobData, 3, 3) as never,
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
    },
  );

  it("uses the failedReason re-read after the terminal observation, not the earlier snapshot", async () => {
    const jobData = {
      reportId: "report-1",
      jobId: "job-1",
      requestedBy: "user-1",
    };
    // The Postgres row lock does not serialize BullMQ transitions: the
    // snapshot the first in-lock getJob returns can still carry attempt A's
    // failedReason while attempt B has already failed underneath it. After
    // observing the terminal state the loader must reread the job and use
    // the fresh metadata — otherwise the durable row freezes A's stale
    // reason and the pending-only CAS keeps the wrong error forever.
    const staleRead = createMockJob(jobData, 4, 4, {
      state: "failed",
      failedReason: "attempt-A stale reason",
    });
    const freshRead = createMockJob(jobData, 4, 4, {
      state: "failed",
      failedReason: "attempt-B latest reason",
    });
    const queue = {
      getJob: vi
        .fn()
        .mockResolvedValueOnce(staleRead)
        .mockResolvedValue(freshRead),
    } as unknown as Queue;
    const registry = {
      get: () => queue,
    } satisfies Pick<QueueRegistry, "get">;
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
        failedReason: "attempt-A stale reason",
      }) as never,
      new Error("attempt-A stale reason") as never,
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
      error: "attempt-B latest reason",
    });
    expect(queue.getJob).toHaveBeenCalledTimes(2);
  });
});
