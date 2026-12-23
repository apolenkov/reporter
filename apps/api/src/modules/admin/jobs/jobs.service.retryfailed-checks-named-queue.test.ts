import { type FailedJob, QUEUE_NAMES, type QueueName } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger";
import type {
  AdminJobHandle,
  AdminJobsQueue,
  AdminJobsQueueRegistry,
  AdminPdfExportIdentity,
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

const defaultOptions = {
  reminderExecutionExists: vi.fn().mockResolvedValue(true),
  retryPdfExportGeneration: vi.fn<RetryPdfExportGeneration>().mockResolvedValue("retried"),
  listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
  getOrganizationTimeZone: () => Promise.resolve("UTC"),
};

describe("JobsService — DLQ admin surface", () => {
  it("retryFailed: checks the named queue domain before the job state", async () => {
    const job = makeJob({
      id: "miswired-active",
      queue: "email-reminder",
      state: "active",
    });
    const reminderExecutionExists = vi.fn();
    const service = new JobsService(
      {
        names: QUEUE_NAMES,
        get: () => makeQueue({ failed: [job] }),
      },
      {
        reminderExecutionExists,
        retryPdfExportGeneration: vi.fn<RetryPdfExportGeneration>(),
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
      },
      createNullLogger(),
    );

    await expect(
      service.retryFailed({
        queue: "ai-provider-test",
        jobId: job.failedJob.id,
      }),
    ).rejects.toThrow(
      "Queue adapter mismatch: requested ai-provider-test, received email-reminder.",
    );

    expect(job.getState).not.toHaveBeenCalled();
    expect(reminderExecutionExists).not.toHaveBeenCalled();
    expect(job.retry).not.toHaveBeenCalled();
    expect(job.removeIfTerminal).not.toHaveBeenCalled();
  });

  it.each(["active", "completed", "waiting"] as const)(
    "removeFailed: declines to remove a job in %s state",
    async (state) => {
      const job = makeJob({
        id: `remove-${state}`,
        queue: "semantic-index",
        state,
      });
      const service = new JobsService(
        makeRegistry(makeQueue({ failed: [job] }), "semantic-index"),
        defaultOptions,
        createNullLogger(),
      );

      const result = await service.removeFailed({
        queue: "semantic-index",
        jobId: job.failedJob.id,
      });

      expect(result).toEqual({ removed: false, jobId: job.failedJob.id });
      expect(job.getState).toHaveBeenCalled();
      expect(job.removeIfTerminal).not.toHaveBeenCalled();
    },
  );

  it.each(["removed", "missing", "state-changed", "identity-changed"] as const)(
    "removeFailed: maps conditional outcome %s truthfully",
    async (outcome) => {
      const job = makeJob({ id: "remove-failed" });
      job.removeIfTerminal.mockResolvedValue(outcome);
      const service = new JobsService(
        makeRegistry(makeQueue({ failed: [job] })),
        defaultOptions,
        createNullLogger(),
      );

      const result = await service.removeFailed({
        queue: "email-reminder",
        jobId: "remove-failed",
      });

      expect(result).toEqual({
        removed: outcome === "removed",
        jobId: "remove-failed",
      });
      expect(job.getState).toHaveBeenCalled();
      expect(job.removeIfTerminal).toHaveBeenCalledOnce();
      expect(job.removeIfTerminal).toHaveBeenCalledWith("failed");
    },
  );

  it("removeFailed: returns removed=false when the job no longer exists", async () => {
    const service = new JobsService(
      makeRegistry(makeQueue({ failed: [], getJob: () => undefined })),
      defaultOptions,
      createNullLogger(),
    );

    await expect(service.removeFailed({ queue: "email-reminder", jobId: "gone" })).resolves.toEqual(
      { removed: false, jobId: "gone" },
    );
  });

  it("removeFailed: checks the named queue domain before the job state", async () => {
    const job = makeJob({
      id: "miswired-completed",
      queue: "email-reminder",
      state: "completed",
    });
    const service = new JobsService(
      {
        names: QUEUE_NAMES,
        get: () => makeQueue({ failed: [job] }),
      },
      defaultOptions,
      createNullLogger(),
    );

    await expect(
      service.removeFailed({
        queue: "ai-provider-test",
        jobId: job.failedJob.id,
      }),
    ).rejects.toThrow(
      "Queue adapter mismatch: requested ai-provider-test, received email-reminder.",
    );

    expect(job.getState).not.toHaveBeenCalled();
    expect(job.removeIfTerminal).not.toHaveBeenCalled();
  });

  it("countFailed: sums exact counts and keeps the per-queue split", async () => {
    const counts = new Map(QUEUE_NAMES.map((name, index) => [name, index + 1] as const));
    const getFailedCounts = new Map<QueueName, ReturnType<typeof vi.fn>>();
    const registry: AdminJobsQueueRegistry = {
      names: QUEUE_NAMES,
      get: (name) => {
        const getFailedCount = vi.fn().mockResolvedValue(counts.get(name));
        getFailedCounts.set(name, getFailedCount);
        return {
          ...makeQueue({ failed: [], failedCount: 999 }),
          getFailedCount,
        };
      },
    };
    const service = new JobsService(registry, defaultOptions, createNullLogger());

    await expect(service.countFailed()).resolves.toEqual({
      count: QUEUE_NAMES.reduce((sum, name) => sum + (counts.get(name) ?? 0), 0),
      byQueue: QUEUE_NAMES.map((queue) => ({
        queue,
        count: counts.get(queue),
      })),
    });
    for (const name of QUEUE_NAMES) {
      expect(getFailedCounts.get(name)).toHaveBeenCalledOnce();
    }
  });
});

describe("JobsService — pdf-export generation retry", () => {
  function pdfQueue(job: FakeJob) {
    return {
      names: QUEUE_NAMES,
      get: (name: QueueName) =>
        name === "pdf-export" ? makeQueue({ failed: [job] }) : makeQueue({ failed: [] }),
    } satisfies AdminJobsQueueRegistry;
  }

  // A retained failed-list entry: queue id `${jobId}-g${generation}` bound to
  // a payload identity carrying the same durable jobId and generation.
  function pdfJob(durableJobId: string, generation: number, state = "failed") {
    return makeJob({
      id: `${durableJobId}-g${generation}`,
      queue: "pdf-export",
      state,
      pdfExportIdentity: {
        jobId: durableJobId,
        reportId: "report-1",
        requestedBy: "user-1",
        generation,
      },
    });
  }

  it("binds the caller-selected queue generation to the durable retry seam", async () => {
    const job = pdfJob("pdf-job-1", 2);
    const retryPdfExportGeneration = vi.fn<RetryPdfExportGeneration>().mockResolvedValue("retried");
    const service = new JobsService(
      pdfQueue(job),
      {
        reminderExecutionExists: vi.fn(),
        retryPdfExportGeneration,
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
      },
      createNullLogger(),
    );

    const result = await service.retryFailed({
      queue: "pdf-export",
      jobId: "pdf-job-1-g2",
    });

    expect(result).toEqual({ retried: true, jobId: "pdf-job-1-g2" });
    // The seam receives the durable jobId plus the generation the caller
    // selected on the queue entry — never the row's current generation,
    // which this layer never reads.
    expect(retryPdfExportGeneration).toHaveBeenCalledTimes(1);
    expect(retryPdfExportGeneration).toHaveBeenCalledWith({
      jobId: "pdf-job-1",
      expectedGeneration: 2,
    });
    // No BullMQ job.retry() or live-state read survives on the pdf path.
    expect(job.getState).not.toHaveBeenCalled();
    expect(job.retry).not.toHaveBeenCalled();
    // The retried entry is superseded by the fresh generation job, so it
    // leaves the failed list instead of keeping the DLQ badge lit.
    expect(job.removeIfTerminal).toHaveBeenCalledTimes(1);
  });

  it("reports the idempotent already-advanced outcome as retried", async () => {
    // A repeat of the same caller-selected generation after a successful
    // transition already holds the requested end state — pending(g+1) with
    // its queue job — so the caller hears success, not a false decline.
    const job = pdfJob("pdf-job-1", 1);
    const retryPdfExportGeneration = vi
      .fn<RetryPdfExportGeneration>()
      .mockResolvedValue("already-advanced");
    const service = new JobsService(
      pdfQueue(job),
      {
        reminderExecutionExists: vi.fn(),
        retryPdfExportGeneration,
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
      },
      createNullLogger(),
    );

    const result = await service.retryFailed({
      queue: "pdf-export",
      jobId: "pdf-job-1-g1",
    });

    expect(result).toEqual({ retried: true, jobId: "pdf-job-1-g1" });
    expect(retryPdfExportGeneration).toHaveBeenCalledWith({
      jobId: "pdf-job-1",
      expectedGeneration: 1,
    });
    expect(job.retry).not.toHaveBeenCalled();
    expect(job.removeIfTerminal).toHaveBeenCalledTimes(1);
  });

  it("a retained g1 queue entry cannot advance a row already failed at g2", async () => {
    // The retained entry still parses a valid generation-1 identity; the
    // durable transition's locked generation check rejects it because the
    // row is already at g2 — no write, no new queue job, no job.retry().
    const job = pdfJob("pdf-job-1", 1);
    const retryPdfExportGeneration = vi
      .fn<RetryPdfExportGeneration>()
      .mockResolvedValue("ineligible");
    const service = new JobsService(
      pdfQueue(job),
      {
        reminderExecutionExists: vi.fn(),
        retryPdfExportGeneration,
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
      },
      createNullLogger(),
    );

    const result = await service.retryFailed({
      queue: "pdf-export",
      jobId: "pdf-job-1-g1",
    });

    expect(retryPdfExportGeneration).toHaveBeenCalledWith({
      jobId: "pdf-job-1",
      expectedGeneration: 1,
    });
    expect(job.removeIfTerminal).not.toHaveBeenCalled();
    expect(result).toEqual({
      retried: false,
      jobId: "pdf-job-1-g1",
      reason: "PDF export row is missing, not failed, or bound to another payload.",
    });
    expect(job.getState).not.toHaveBeenCalled();
    expect(job.retry).not.toHaveBeenCalled();
    expect(job.removeIfTerminal).not.toHaveBeenCalled();
  });

  it.each([
    [{ jobId: "pdf-job-null-g1", identity: null }, "pdf-job-null-g1"],
    [
      {
        jobId: "pdf-job-mismatch-g1",
        identity: {
          jobId: "other-job",
          reportId: "report-1",
          requestedBy: "user-1",
          generation: 1,
        },
      },
      "pdf-job-mismatch-g1",
    ],
    [
      {
        // The generation inside the queue id disagrees with the payload's.
        jobId: "pdf-job-skew-g2",
        identity: {
          jobId: "pdf-job-skew",
          reportId: "report-1",
          requestedBy: "user-1",
          generation: 1,
        },
      },
      "pdf-job-skew-g2",
    ],
  ] as const)(
    "rejects malformed or mismatched payload identity with zero writes and zero retry",
    async ({ jobId, identity }, requestedId) => {
      const job = makeJob({
        id: jobId,
        queue: "pdf-export",
        pdfExportIdentity: identity,
      });
      const retryPdfExportGeneration = vi.fn<RetryPdfExportGeneration>();
      const service = new JobsService(
        pdfQueue(job),
        {
          reminderExecutionExists: vi.fn(),
          retryPdfExportGeneration,
          listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
          getOrganizationTimeZone: () => Promise.resolve("UTC"),
        },
        createNullLogger(),
      );

      const result = await service.retryFailed({
        queue: "pdf-export",
        jobId: requestedId,
      });

      expect(result).toEqual({
        retried: false,
        jobId: requestedId,
        reason: "PDF export payload identity is missing or mismatched.",
      });
      expect(retryPdfExportGeneration).not.toHaveBeenCalled();
      expect(job.getState).not.toHaveBeenCalled();
      expect(job.retry).not.toHaveBeenCalled();
      expect(job.removeIfTerminal).not.toHaveBeenCalled();
    },
  );

  it("propagates a rejected generation retry as an uncertain error, not a success", async () => {
    const job = pdfJob("pdf-job-3", 1);
    const retryPdfExportGeneration = vi
      .fn<RetryPdfExportGeneration>()
      .mockRejectedValue(new Error("queue add acknowledgement lost"));
    const service = new JobsService(
      pdfQueue(job),
      {
        reminderExecutionExists: vi.fn(),
        retryPdfExportGeneration,
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
      },
      createNullLogger(),
    );

    await expect(
      service.retryFailed({ queue: "pdf-export", jobId: "pdf-job-3-g1" }),
    ).rejects.toThrow("queue add acknowledgement lost");
    expect(job.retry).not.toHaveBeenCalled();
  });

  it("never inspects live queue state on the pdf path — the durable row arbitrates", async () => {
    // A stale UI request can name a queue job that is no longer failed; the
    // durable transition still decides eligibility — no queue-state precheck.
    const job = pdfJob("pdf-job-active", 1, "active");
    const retryPdfExportGeneration = vi
      .fn<RetryPdfExportGeneration>()
      .mockResolvedValue("ineligible");
    const service = new JobsService(
      pdfQueue(job),
      {
        reminderExecutionExists: vi.fn(),
        retryPdfExportGeneration,
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
      },
      createNullLogger(),
    );

    const result = await service.retryFailed({
      queue: "pdf-export",
      jobId: "pdf-job-active-g1",
    });

    expect(retryPdfExportGeneration).toHaveBeenCalledTimes(1);
    expect(job.getState).not.toHaveBeenCalled();
    expect(job.retry).not.toHaveBeenCalled();
    expect(result).toEqual({
      retried: false,
      jobId: "pdf-job-active-g1",
      reason: "PDF export row is missing, not failed, or bound to another payload.",
    });
  });
});
