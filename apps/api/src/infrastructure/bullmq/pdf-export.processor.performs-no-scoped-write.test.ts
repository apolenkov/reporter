import {
  AUTH_COOKIE_NAME,
  type PdfExportJob,
  pdfExportJobSchema,
} from "@weeklyreport/shared";
import type { Job, Queue } from "bullmq";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type AppLogger, createNullLogger } from "../../lib/logger.js";
import type {
  PdfExportJobRecord,
  PdfExportLockedJobWrites,
  PdfExportRepository,
  PdfRenderer,
} from "../../modules/pdf-export/index.js";
import { NOOP_PDF_EXPORT_TELEMETRY } from "../../test-utils/pdf-export.js";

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

  it("performs no scoped write when the freshly re-read payload mismatches the durable identity", async () => {
    // Composed regression: the real PdfExportService.reconcileTerminalState
    // runs inside the fake repository's locked-writes scope. The failed event
    // claims identity A; the first queue snapshot still carries A, but the
    // reread after the terminal observation returns rebound payload B — so
    // the durable row must see no write at all.
    const { PdfExportService: RealPdfExportService } = await vi.importActual<
      typeof import("../../modules/pdf-export/pdf-export.service.js")
    >("../../modules/pdf-export/pdf-export.service.js");

    const identityA = {
      jobId: "759b2767-0f86-41e2-b025-49730ca010e4",
      reportId: "659b2767-0f86-41e2-b025-49730ca010e4",
      requestedBy: "00000000-0000-4000-8000-00000000aaaa",
      generation: 1,
    };
    const durableJob: PdfExportJobRecord = {
      ...pdfExportJobSchema.parse({
        jobId: identityA.jobId,
        reportId: identityA.reportId,
        status: "queued",
        generation: 1,
        requestedAt: new Date("2026-06-09T00:00:00Z"),
        completedAt: null,
        checksum: null,
        templateVersion: "phase-2-pdf-v1",
        artifactUrl: null,
      }),
      requestedBy: identityA.requestedBy,
    };
    const writes = {
      markFailed: vi
        .fn<(generation: number, error: string) => Promise<void>>()
        .mockResolvedValue(undefined),
      markCompleted: vi
        .fn<
          (
            generation: number,
            artifactUrl: string,
            checksum: string,
          ) => Promise<PdfExportJob>
        >()
        .mockRejectedValue(new Error("not used in this test")),
      markRecoveryRequired: vi
        .fn<(generation: number) => Promise<void>>()
        .mockResolvedValue(undefined),
      advanceGeneration: vi
        .fn<(expectedGeneration: number) => Promise<void>>()
        .mockResolvedValue(undefined),
    } satisfies PdfExportLockedJobWrites;
    let settled = false;
    const repository: PdfExportRepository = {
      getPublishedReportForExport: () => Promise.resolve(null),
      createExportJob: () => Promise.reject(new Error("not used in this test")),
      getPublishedReportForJob: () => Promise.resolve(null),
      getExportJob: () => Promise.resolve(durableJob),
      saveExportJob: () => Promise.reject(new Error("not used in this test")),
      markExportFailed: () => Promise.resolve(),
      listPendingExportCandidates: () => Promise.resolve([]),
      runLockedExportJob: (_jobId, run) =>
        run(durableJob, writes).finally(() => {
          settled = true;
        }),
    };
    const realService = new RealPdfExportService(
      repository,
      createNullLogger(),
      { enqueue: () => Promise.resolve() },
      NOOP_PDF_EXPORT_TELEMETRY,
      {
        PDF_BASE_URL: "http://localhost:3000",
        PDF_EXPORT_JWT_SECRET: "test-pdf-export-secret-at-least-32-chars",
      },
    );

    const staleRead = createMockJob(identityA, 4, 4, {
      state: "failed",
      failedReason: "attempt-A stale reason",
    });
    const freshRead = createMockJob(
      {
        jobId: identityA.jobId,
        reportId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        requestedBy: "00000000-0000-4000-8000-00000000bbbb",
      },
      4,
      4,
      { state: "failed", failedReason: "rebound payload failure" },
    );
    const queue = {
      getJob: vi
        .fn()
        .mockResolvedValueOnce(staleRead)
        .mockResolvedValue(freshRead),
    } as unknown as Queue;
    const processor = new PdfExportProcessor(
      realService,
      createMockRenderer(),
      STUB_ENV,
      createNullLogger(),
      createMockArtifactStore(),
      { get: () => queue },
    );
    processor.onModuleInit();
    const instances = (
      Worker as unknown as {
        instances: { handlers: Record<string, (...args: never[]) => void> }[];
      }
    ).instances;
    const failedHandler = instances.at(-1)?.handlers.failed;

    failedHandler?.(
      createMockJob(identityA, 3, 3) as never,
      new Error("attempt-A crashed") as never,
    );

    await vi.waitFor(() => {
      expect(settled).toBe(true);
    });
    expect(writes.markFailed).not.toHaveBeenCalled();
    expect(writes.markCompleted).not.toHaveBeenCalled();
    expect(writes.markRecoveryRequired).not.toHaveBeenCalled();
    expect(writes.advanceGeneration).not.toHaveBeenCalled();
  });
});
