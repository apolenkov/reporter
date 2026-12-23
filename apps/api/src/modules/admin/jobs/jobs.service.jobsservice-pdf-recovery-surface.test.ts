import {
  type FailedJob,
  type PdfRecoveryCursor,
  type PdfRecoveryJob,
  QUEUE_NAMES,
  type QueueName,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger";
import type {
  AdminJobHandle,
  AdminJobsQueue,
  AdminJobsQueueRegistry,
  AdminPdfExportIdentity,
  AdminPdfExportRetryOutcome,
} from "../admin-jobs/admin-jobs.port.js";
import { JobsService } from "./jobs.service";
import {
  type DomainReferenceSource,
  type RetryPdfExportGeneration,
} from "./jobs.service.fixtures.js";

interface FakeJob extends AdminJobHandle {
  readonly getState: ReturnType<typeof vi.fn<() => Promise<string>>>;
  readonly retry: ReturnType<typeof vi.fn<() => Promise<void>>>;
  readonly removeIfTerminal: ReturnType<typeof vi.fn<AdminJobHandle["removeIfTerminal"]>>;
}

function makeDomainReference(
  queue: QueueName,
  { reminderExecutionId, pdfExportIdentity, id }: DomainReferenceSource,
): AdminJobHandle["domainReference"] {
  if (queue === "email-reminder") return { queue, reminderExecutionId };
  if (queue === "pdf-export") {
    return {
      queue,
      pdfExportIdentity:
        pdfExportIdentity === undefined
          ? {
              jobId: id,
              reportId: "report-1",
              requestedBy: "user-1",
              generation: 1,
            }
          : pdfExportIdentity,
    };
  }
  return { queue };
}

function makeJob(
  overrides: Partial<FailedJob> & {
    id: string;
    queue?: QueueName;
    reminderExecutionId?: string | null;
    pdfExportIdentity?: AdminPdfExportIdentity | null;
    state?: string;
  },
): FakeJob {
  const {
    queue = "email-reminder",
    reminderExecutionId = null,
    pdfExportIdentity,
    state = "failed",
    ...failedJobOverrides
  } = overrides;
  return {
    failedJob: {
      name: "send-reminder-email",
      failedReason: "SMTP timeout",
      stacktrace: ["at smtpClient.send (smtp.ts:42)"],
      attemptsMade: 3,
      timestamp: 1_700_000_000_000,
      ...failedJobOverrides,
    },
    domainReference: makeDomainReference(queue, {
      reminderExecutionId,
      pdfExportIdentity,
      id: overrides.id,
    }),
    getState: vi.fn<() => Promise<string>>().mockResolvedValue(state),
    retry: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    removeIfTerminal: vi.fn<AdminJobHandle["removeIfTerminal"]>().mockResolvedValue("removed"),
  };
}

function makeQueue(opts: {
  failed: FakeJob[];
  getJob?: (id: string) => FakeJob | undefined;
  failedCount?: number;
}) {
  const queue = {
    getFailed: vi.fn((start: number, end: number) => {
      // BullMQ getFailed is inclusive on both bounds.
      return Promise.resolve(opts.failed.slice(start, end + 1));
    }),
    getJob: vi.fn((id: string) => {
      if (opts.getJob) return Promise.resolve(opts.getJob(id));
      return Promise.resolve(opts.failed.find((job) => job.failedJob.id === id));
    }),
    getFailedCount: vi.fn(() => Promise.resolve(opts.failedCount ?? opts.failed.length)),
  } satisfies AdminJobsQueue;
  return queue;
}

function makeRegistry(
  queue: AdminJobsQueue,
  queueName: QueueName = "email-reminder",
): AdminJobsQueueRegistry {
  return {
    names: QUEUE_NAMES,
    get: (name) => (name === queueName ? queue : makeQueue({ failed: [], failedCount: 0 })),
  };
}

describe("JobsService — pdf recovery surface", () => {
  const RECOVERY_ROW: PdfRecoveryJob = {
    jobId: "55555555-5555-4555-8555-555555555555",
    reportId: "66666666-6666-4666-8666-666666666666",
    reportPeriodStart: new Date("2026-08-24T00:00:00.000Z"),
    reportPeriodEnd: new Date("2026-08-30T00:00:00.000Z"),
    generation: 2,
    requestedBy: "77777777-7777-4777-8777-777777777777",
    requesterName: "Head User",
    status: "recovery_required",
    createdAt: new Date("2026-09-01T10:00:00.000Z"),
  };

  function recoveryService(
    overrides: Partial<{
      retryPdfExportGeneration: RetryPdfExportGeneration;
      listPdfRecoveryJobs: (page: {
        cursor?: PdfRecoveryCursor;
        take: number;
      }) => Promise<readonly PdfRecoveryJob[]>;
    }> = {},
  ) {
    return new JobsService(
      makeRegistry(makeQueue({ failed: [] })),
      {
        reminderExecutionExists: vi.fn(),
        retryPdfExportGeneration: vi.fn<RetryPdfExportGeneration>().mockResolvedValue("retried"),
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("Europe/Moscow"),
        ...overrides,
      },
      createNullLogger(),
    );
  }

  it("lists quarantined export rows from the durable side, never Redis", async () => {
    const listPdfRecoveryJobs = vi.fn().mockResolvedValue([RECOVERY_ROW]);
    const service = recoveryService({ listPdfRecoveryJobs });

    await expect(service.listPdfRecovery()).resolves.toEqual({
      jobs: [RECOVERY_ROW],
      nextCursor: null,
      organizationTimeZone: "Europe/Moscow",
    });
    expect(listPdfRecoveryJobs).toHaveBeenCalledWith({ take: 50 });
  });

  it("returns the last row as the cursor when a page is full", async () => {
    const second = {
      ...RECOVERY_ROW,
      jobId: "88888888-8888-4888-8888-888888888888",
    };
    const listPdfRecoveryJobs = vi.fn().mockResolvedValue([RECOVERY_ROW, second]);
    const service = recoveryService({ listPdfRecoveryJobs });
    const cursor = {
      createdAt: RECOVERY_ROW.createdAt,
      jobId: "99999999-9999-4999-8999-999999999999",
    };

    await expect(service.listPdfRecovery({ cursor, limit: 2 })).resolves.toEqual({
      jobs: [RECOVERY_ROW, second],
      nextCursor: { createdAt: second.createdAt, jobId: second.jobId },
      organizationTimeZone: "Europe/Moscow",
    });
    expect(listPdfRecoveryJobs).toHaveBeenCalledWith({ cursor, take: 2 });
  });

  it.each(["retried", "already-advanced", "ineligible"] as const)(
    "retryPdfRecovery passes {jobId, expectedGeneration} and reports the verbatim %s outcome",
    async (outcome) => {
      const retryPdfExportGeneration = vi.fn<RetryPdfExportGeneration>().mockResolvedValue(outcome);
      const service = recoveryService({ retryPdfExportGeneration });

      const input = {
        jobId: RECOVERY_ROW.jobId,
        expectedGeneration: RECOVERY_ROW.generation,
      };
      await expect(service.retryPdfRecovery(input)).resolves.toEqual({
        jobId: RECOVERY_ROW.jobId,
        outcome,
      });
      expect(retryPdfExportGeneration).toHaveBeenCalledWith(input);
    },
  );

  // The queue entry the row's generation last dispatched — superseded the
  // moment the retry commits a new generation.
  function supersededEntry() {
    return makeJob({
      id: `${RECOVERY_ROW.jobId}-g${RECOVERY_ROW.generation}`,
      queue: "pdf-export",
      pdfExportIdentity: {
        jobId: RECOVERY_ROW.jobId,
        reportId: RECOVERY_ROW.reportId,
        requestedBy: RECOVERY_ROW.requestedBy,
        generation: RECOVERY_ROW.generation,
      },
    });
  }

  function recoveryQueueService(outcome: AdminPdfExportRetryOutcome, superseded?: FakeJob) {
    const pdfQueue = makeQueue({ failed: superseded ? [superseded] : [] });
    const service = new JobsService(
      {
        names: QUEUE_NAMES,
        get: (name: QueueName) => (name === "pdf-export" ? pdfQueue : makeQueue({ failed: [] })),
      },
      {
        reminderExecutionExists: vi.fn(),
        retryPdfExportGeneration: vi.fn<RetryPdfExportGeneration>().mockResolvedValue(outcome),
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
      },
      createNullLogger(),
    );
    return { service, pdfQueue };
  }

  const INPUT = {
    jobId: RECOVERY_ROW.jobId,
    expectedGeneration: RECOVERY_ROW.generation,
  };

  it.each(["retried", "already-advanced"] as const)(
    "retryPdfRecovery drops the superseded queue entry on a %s outcome",
    async (outcome) => {
      const superseded = supersededEntry();
      const { service } = recoveryQueueService(outcome, superseded);

      await expect(service.retryPdfRecovery(INPUT)).resolves.toEqual({
        jobId: RECOVERY_ROW.jobId,
        outcome,
      });
      expect(superseded.removeIfTerminal).toHaveBeenCalledTimes(1);
    },
  );

  it("retryPdfRecovery resolves cleanly when no superseded queue entry exists", async () => {
    const { service, pdfQueue } = recoveryQueueService("retried");

    await expect(service.retryPdfRecovery(INPUT)).resolves.toEqual({
      jobId: RECOVERY_ROW.jobId,
      outcome: "retried",
    });
    expect(pdfQueue.getJob).toHaveBeenCalledWith(`${INPUT.jobId}-g2`);
  });

  it("retryPdfRecovery touches no queue entry when the durable row declines", async () => {
    const superseded = supersededEntry();
    const { service, pdfQueue } = recoveryQueueService("ineligible", superseded);

    await expect(service.retryPdfRecovery(INPUT)).resolves.toEqual({
      jobId: RECOVERY_ROW.jobId,
      outcome: "ineligible",
    });
    expect(pdfQueue.getJob).not.toHaveBeenCalled();
    expect(superseded.removeIfTerminal).not.toHaveBeenCalled();
  });

  it.each(["remove", "lookup"] as const)(
    "retryPdfRecovery still reports retried when the superseded entry's %s fails",
    async (failure) => {
      const superseded = supersededEntry();
      if (failure === "remove") {
        superseded.removeIfTerminal.mockRejectedValue(new Error("job lock lost"));
      }
      const { service, pdfQueue } = recoveryQueueService("retried", superseded);
      if (failure === "lookup") {
        pdfQueue.getJob.mockRejectedValue(new Error("redis read failed"));
      }

      await expect(service.retryPdfRecovery(INPUT)).resolves.toEqual({
        jobId: RECOVERY_ROW.jobId,
        outcome: "retried",
      });
    },
  );
});
