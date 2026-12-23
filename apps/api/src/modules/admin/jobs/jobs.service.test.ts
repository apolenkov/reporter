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
  it.each(QUEUE_NAMES)("lists failed jobs for the monitored %s queue", async (queue) => {
    const job = makeJob({ id: `${queue}-job`, queue });
    const registry = {
      names: QUEUE_NAMES,
      get: (name: (typeof QUEUE_NAMES)[number]) =>
        makeQueue({ failed: name === queue ? [job] : [] }),
    };
    const service = new JobsService(registry, defaultOptions, createNullLogger());

    await expect(service.listFailed({ queue })).resolves.toEqual({
      jobs: [job.failedJob],
      nextCursor: null,
    });
  });

  it("listFailed: returns mapped failed jobs with default page size", async () => {
    const failed = Array.from({ length: 3 }, (_, i) =>
      makeJob({ id: `job-${i}`, attemptsMade: i + 1 }),
    );
    const service = new JobsService(
      makeRegistry(makeQueue({ failed })),
      defaultOptions,
      createNullLogger(),
    );

    const result = await service.listFailed({ queue: "email-reminder" });

    expect(result.jobs).toHaveLength(3);
    expect(result.jobs[0]).toMatchObject({
      id: "job-0",
      name: "send-reminder-email",
      failedReason: "SMTP timeout",
      attemptsMade: 1,
      timestamp: 1_700_000_000_000,
    });
    expect(result.jobs[0]?.stacktrace).toEqual(["at smtpClient.send (smtp.ts:42)"]);
    // 3 jobs returned in a 50-slot page → cursor is exhausted.
    expect(result.nextCursor).toBeNull();
  });

  it("listFailed: uses (start, start+limit-1) as inclusive bounds for BullMQ pagination", async () => {
    const failed = Array.from({ length: 60 }, (_, i) => makeJob({ id: `job-${i}` }));
    const queue = makeQueue({ failed });
    const service = new JobsService(makeRegistry(queue), defaultOptions, createNullLogger());

    await service.listFailed({ queue: "email-reminder", cursor: 0, limit: 50 });
    expect(queue.getFailed).toHaveBeenCalledWith(0, 49);

    await service.listFailed({
      queue: "email-reminder",
      cursor: 50,
      limit: 50,
    });
    expect(queue.getFailed).toHaveBeenLastCalledWith(50, 99);
  });

  it("listFailed: advances cursor while page is full and returns null when partial", async () => {
    const failed = Array.from({ length: 70 }, (_, i) => makeJob({ id: `job-${i}` }));
    const service = new JobsService(
      makeRegistry(makeQueue({ failed })),
      defaultOptions,
      createNullLogger(),
    );

    const page1 = await service.listFailed({
      queue: "email-reminder",
      limit: 50,
    });
    expect(page1.jobs).toHaveLength(50);
    expect(page1.nextCursor).toBe(50);

    const page2 = await service.listFailed({
      queue: "email-reminder",
      cursor: 50,
      limit: 50,
    });
    expect(page2.jobs).toHaveLength(20);
    expect(page2.nextCursor).toBeNull();
  });

  it("listFailed: fails loud when the registry returns a handle from another queue domain", async () => {
    const job = makeJob({ id: "miswired-listed", queue: "email-reminder" });
    const service = new JobsService(
      {
        names: QUEUE_NAMES,
        get: () => makeQueue({ failed: [job] }),
      },
      defaultOptions,
      createNullLogger(),
    );

    await expect(service.listFailed({ queue: "ai-provider-test" })).rejects.toThrow(
      "Queue adapter mismatch: requested ai-provider-test, received email-reminder.",
    );
  });

  it("retryFailed: calls job.retry() on the resolved job and reports retried=true", async () => {
    const job = makeJob({ id: "job-99" });
    const service = new JobsService(
      makeRegistry(makeQueue({ failed: [job] })),
      defaultOptions,
      createNullLogger(),
    );

    const result = await service.retryFailed({
      queue: "email-reminder",
      jobId: "job-99",
    });

    expect(job.retry).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ retried: true, jobId: "job-99" });
  });

  it.each(["removed", "missing", "state-changed", "identity-changed"] as const)(
    "retryFailed: maps stale-reminder cleanup outcome %s truthfully",
    async (outcome) => {
      const job = makeJob({
        id: "job-stale",
        reminderExecutionId: "missing-execution",
      });
      const retryPdfExportGeneration = vi.fn<RetryPdfExportGeneration>();
      job.removeIfTerminal.mockResolvedValue(outcome);
      const service = new JobsService(
        makeRegistry(makeQueue({ failed: [job] })),
        {
          reminderExecutionExists: vi.fn().mockResolvedValue(false),
          retryPdfExportGeneration,
          listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
          getOrganizationTimeZone: () => Promise.resolve("UTC"),
        },
        createNullLogger(),
      );

      const result = await service.retryFailed({
        queue: "email-reminder",
        jobId: "job-stale",
      });

      expect(job.retry).not.toHaveBeenCalled();
      expect(job.removeIfTerminal).toHaveBeenCalledOnce();
      expect(job.removeIfTerminal).toHaveBeenCalledWith("failed");
      expect(retryPdfExportGeneration).not.toHaveBeenCalled();
      expect(result).toEqual({
        retried: false,
        removed: outcome === "removed",
        reason: "Reminder execution missing-execution no longer exists.",
        jobId: "job-stale",
      });
    },
  );

  it("retryFailed: retries a live execution job without treating its old body as authoritative", async () => {
    const job = makeJob({
      id: "job-live",
      reminderExecutionId: "existing-execution",
    });
    const reviveFailedReminderExecution = vi.fn().mockResolvedValue(undefined);
    const retryPdfExportGeneration = vi.fn<RetryPdfExportGeneration>();
    const service = new JobsService(
      makeRegistry(makeQueue({ failed: [job] })),
      {
        reminderExecutionExists: vi.fn().mockResolvedValue(true),
        reviveFailedReminderExecution,
        retryPdfExportGeneration,
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
      },
      createNullLogger(),
    );

    const result = await service.retryFailed({
      queue: "email-reminder",
      jobId: "job-live",
    });

    expect(job.removeIfTerminal).not.toHaveBeenCalled();
    expect(reviveFailedReminderExecution).toHaveBeenCalledWith("existing-execution");
    expect(job.retry).toHaveBeenCalledTimes(1);
    expect(retryPdfExportGeneration).not.toHaveBeenCalled();
    expect(result).toEqual({ retried: true, jobId: "job-live" });
  });

  it.each(
    QUEUE_NAMES.filter(
      (queue): queue is Exclude<QueueName, "email-reminder" | "pdf-export"> =>
        queue !== "email-reminder" && queue !== "pdf-export",
    ),
  )(
    "retryFailed: retries a %s executionId in its own domain without reminder validation",
    async (queue) => {
      const job = makeJob({
        id: `${queue}-failed`,
        queue,
        reminderExecutionId: "foreign-execution-id",
      });
      const reminderExecutionExists = vi.fn().mockResolvedValue(false);
      const retryPdfExportGeneration = vi.fn<RetryPdfExportGeneration>();
      const registry = {
        names: QUEUE_NAMES,
        get: (name: QueueName) => makeQueue({ failed: name === queue ? [job] : [] }),
      };
      const service = new JobsService(
        registry,
        {
          reminderExecutionExists,
          retryPdfExportGeneration,
          listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
          getOrganizationTimeZone: () => Promise.resolve("UTC"),
        },
        createNullLogger(),
      );

      const result = await service.retryFailed({
        queue,
        jobId: job.failedJob.id,
      });

      expect(reminderExecutionExists).not.toHaveBeenCalled();
      expect(retryPdfExportGeneration).not.toHaveBeenCalled();
      expect(job.removeIfTerminal).not.toHaveBeenCalled();
      expect(job.retry).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ retried: true, jobId: job.failedJob.id });
    },
  );

  it("retryFailed: fails loud when a registry returns a handle from another queue domain", async () => {
    const job = makeJob({
      id: "miswired-job",
      queue: "email-reminder",
      reminderExecutionId: "reminder-execution",
    });
    const reminderExecutionExists = vi.fn().mockResolvedValue(false);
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

    expect(reminderExecutionExists).not.toHaveBeenCalled();
    expect(job.removeIfTerminal).not.toHaveBeenCalled();
    expect(job.retry).not.toHaveBeenCalled();
  });

  it("retryFailed: returns retried=false when the job no longer exists (pruned / parallel retry)", async () => {
    const service = new JobsService(
      makeRegistry(makeQueue({ failed: [], getJob: () => undefined })),
      defaultOptions,
      createNullLogger(),
    );

    const result = await service.retryFailed({
      queue: "email-reminder",
      jobId: "gone",
    });

    expect(result).toEqual({ retried: false, jobId: "gone" });
  });

  it.each(["active", "completed", "waiting"] as const)(
    "retryFailed: declines an email-reminder job in %s state before reminder handling",
    async (state) => {
      const job = makeJob({
        id: `job-${state}`,
        reminderExecutionId: "existing-execution",
        state,
      });
      const reminderExecutionExists = vi.fn().mockResolvedValue(true);
      const reviveFailedReminderExecution = vi.fn().mockResolvedValue(undefined);
      const retryPdfExportGeneration = vi.fn<RetryPdfExportGeneration>();
      const service = new JobsService(
        makeRegistry(makeQueue({ failed: [job] })),
        {
          reminderExecutionExists,
          reviveFailedReminderExecution,
          retryPdfExportGeneration,
          listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
          getOrganizationTimeZone: () => Promise.resolve("UTC"),
        },
        createNullLogger(),
      );

      const result = await service.retryFailed({
        queue: "email-reminder",
        jobId: job.failedJob.id,
      });

      expect(result).toMatchObject({
        retried: false,
        jobId: job.failedJob.id,
      });
      // The failed-state guard runs before every reminder-domain mutation.
      expect(job.getState).toHaveBeenCalled();
      expect(reminderExecutionExists).not.toHaveBeenCalled();
      expect(reviveFailedReminderExecution).not.toHaveBeenCalled();
      expect(job.retry).not.toHaveBeenCalled();
      expect(job.removeIfTerminal).not.toHaveBeenCalled();
      expect(retryPdfExportGeneration).not.toHaveBeenCalled();
    },
  );

  it("retryFailed: leaves a stale-reminder job untouched while it is not failed", async () => {
    const job = makeJob({
      id: "job-stale-completed",
      reminderExecutionId: "missing-execution",
      state: "completed",
    });
    const reminderExecutionExists = vi.fn().mockResolvedValue(false);
    const service = new JobsService(
      makeRegistry(makeQueue({ failed: [job] })),
      {
        reminderExecutionExists,
        reviveFailedReminderExecution: vi.fn(),
        retryPdfExportGeneration: vi.fn<RetryPdfExportGeneration>(),
        listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
        getOrganizationTimeZone: () => Promise.resolve("UTC"),
      },
      createNullLogger(),
    );

    const result = await service.retryFailed({
      queue: "email-reminder",
      jobId: "job-stale-completed",
    });

    expect(result).toMatchObject({
      retried: false,
      jobId: "job-stale-completed",
    });
    expect(job.getState).toHaveBeenCalled();
    expect(reminderExecutionExists).not.toHaveBeenCalled();
    expect(job.removeIfTerminal).not.toHaveBeenCalled();
    expect(job.retry).not.toHaveBeenCalled();
  });

  it.each(["active", "completed", "waiting"] as const)(
    "retryFailed: declines a %s job on a non-reminder queue without mutation",
    async (state) => {
      const job = makeJob({
        id: `semantic-${state}`,
        queue: "semantic-index",
        state,
      });
      const reminderExecutionExists = vi.fn();
      const retryPdfExportGeneration = vi.fn<RetryPdfExportGeneration>();
      const service = new JobsService(
        makeRegistry(makeQueue({ failed: [job] }), "semantic-index"),
        {
          reminderExecutionExists,
          retryPdfExportGeneration,
          listPdfRecoveryJobs: vi.fn().mockResolvedValue([]),
          getOrganizationTimeZone: () => Promise.resolve("UTC"),
        },
        createNullLogger(),
      );

      const result = await service.retryFailed({
        queue: "semantic-index",
        jobId: job.failedJob.id,
      });

      expect(result).toMatchObject({
        retried: false,
        jobId: job.failedJob.id,
      });
      expect(job.getState).toHaveBeenCalled();
      expect(reminderExecutionExists).not.toHaveBeenCalled();
      expect(retryPdfExportGeneration).not.toHaveBeenCalled();
      expect(job.retry).not.toHaveBeenCalled();
      expect(job.removeIfTerminal).not.toHaveBeenCalled();
    },
  );
});
