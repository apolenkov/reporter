import { Logger } from "@nestjs/common";
import type { Job, Queue } from "bullmq";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  type OrphanQueueProbe,
  type ReconcileTerminalState,
  type ScanOrphanedPendingExports,
} from "./pdf-export-reconciliation.scheduler.fixtures.js";
import { PdfExportReconciliationScheduler } from "./pdf-export-reconciliation.scheduler.js";

function job(input: {
  jobId: string;
  generation?: number;
  omitGeneration?: boolean;
  queueId?: string | undefined;
  reportId?: string;
  requestedBy?: string;
  failedReason?: string;
  returnvalue?: unknown;
  state?: Awaited<ReturnType<Job["getState"]>>;
  stateError?: Error;
}): Job<unknown> {
  const generation = input.omitGeneration ? undefined : (input.generation ?? 1);
  return {
    // `in` keeps an explicit `undefined` — an id-less delivery — distinct
    // from an omitted option that defaults to the dispatch-correct id.
    id:
      "queueId" in input
        ? input.queueId
        : generation === undefined
          ? input.jobId
          : `${input.jobId}-g${generation}`,
    data: {
      jobId: input.jobId,
      reportId: input.reportId ?? "report-1",
      requestedBy: input.requestedBy ?? "user-1",
      ...(generation === undefined ? {} : { generation }),
    },
    failedReason: input.failedReason,
    finishedOn: Date.now(),
    getState: input.stateError
      ? vi.fn().mockRejectedValue(input.stateError)
      : vi
          .fn()
          .mockResolvedValue(
            input.state ?? (input.failedReason ? "failed" : "completed"),
          ),
    returnvalue: input.returnvalue,
  } as unknown as Job<unknown>;
}

// `listed` is what getJobs(["completed","failed"]) captured; `current` is what
// a fresh getJob returns when the loader runs inside the row lock — the two
// can disagree once a retry moved the job on.
function queueWith(
  listed: Job<unknown>[],
  current?: ReadonlyMap<string, Job<unknown>>,
): Queue {
  const byId =
    current ?? new Map(listed.map((entry) => [entry.id, entry] as const));
  return {
    getJobs: vi.fn().mockResolvedValue(listed),
    getJob: vi.fn((id: string) => Promise.resolve(byId.get(id))),
  } as unknown as Queue;
}

// Mimics the service contract: the loader runs inside the lock and a null
// result declines the write. Keeps the loader results inspectable.
function recordingReconcile(loaderResults: unknown[]) {
  return vi
    .fn<ReconcileTerminalState>()
    .mockImplementation(async (_identity, loadCurrentTerminalState) => {
      const state = await loadCurrentTerminalState();
      loaderResults.push(state);
      return state !== null;
    });
}

// runOnce exercises both passes; each test overrides only the collaborator
// under scrutiny. The default scan resolves without probing the queue.
function service(overrides: {
  reconcileTerminalState?: ReconcileTerminalState;
  scanOrphanedPendingExports?: ScanOrphanedPendingExports;
}) {
  return {
    reconcileTerminalState:
      overrides.reconcileTerminalState ?? vi.fn<ReconcileTerminalState>(),
    scanOrphanedPendingExports:
      overrides.scanOrphanedPendingExports ??
      vi.fn<ScanOrphanedPendingExports>().mockResolvedValue(undefined),
  };
}

describe("PdfExportReconciliationScheduler", () => {
  afterEach(() => vi.restoreAllMocks());

  it("isolates a state lookup failure and reconciles the valid sibling", async () => {
    const logError = vi
      .spyOn(Logger.prototype, "error")
      .mockImplementation(() => undefined);
    const loaderResults: unknown[] = [];
    const reconcileTerminalState = recordingReconcile(loaderResults);
    const queue = queueWith([
      job({
        jobId: "state-unavailable",
        stateError: new Error("Redis lookup failed"),
      }),
      job({
        jobId: "completed-sibling",
        state: "completed",
        returnvalue: {
          artifactUrl: "/pdfs/completed-sibling.pdf",
          checksum: "sha-sibling",
        },
      }),
    ]);
    const scheduler = new PdfExportReconciliationScheduler(
      service({ reconcileTerminalState }),
      { get: () => queue },
    );

    await expect(scheduler.runOnce()).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledWith(
      "pdf-export terminal reconciliation failed",
      { jobId: "state-unavailable", error: "Redis lookup failed" },
    );
    expect(reconcileTerminalState).toHaveBeenCalledTimes(2);
    expect(loaderResults).toEqual([
      {
        jobId: "completed-sibling",
        reportId: "report-1",
        requestedBy: "user-1",
        generation: 1,
        status: "completed",
        artifactUrl: "/pdfs/completed-sibling.pdf",
        checksum: "sha-sibling",
      },
    ]);
  });

  it("re-reads the job after the terminal observation so a newer attempt's failedReason wins", async () => {
    // The first in-lock getJob still returns attempt A's snapshot while
    // attempt B has already failed underneath it — the Postgres row lock
    // does not serialize BullMQ transitions. After observing the terminal
    // state the loader must reread the job and persist the fresh metadata,
    // not the stale snapshot's failedReason.
    const staleRead = job({
      jobId: "job-1",
      state: "failed",
      failedReason: "attempt-A stale reason",
    });
    const freshRead = job({
      jobId: "job-1",
      state: "failed",
      failedReason: "attempt-B latest reason",
    });
    const loaderResults: unknown[] = [];
    const reconcileTerminalState = recordingReconcile(loaderResults);
    const queue = {
      getJobs: vi
        .fn()
        .mockResolvedValue([job({ jobId: "job-1", state: "failed" })]),
      getJob: vi
        .fn()
        .mockResolvedValueOnce(staleRead)
        .mockResolvedValue(freshRead),
    } as unknown as Queue;
    const scheduler = new PdfExportReconciliationScheduler(
      service({ reconcileTerminalState }),
      { get: () => queue },
    );

    await scheduler.runOnce();

    expect(queue.getJob).toHaveBeenCalledTimes(2);
    expect(loaderResults).toEqual([
      {
        jobId: "job-1",
        reportId: "report-1",
        requestedBy: "user-1",
        generation: 1,
        status: "failed",
        error: "attempt-B latest reason",
      },
    ]);
  });

  it("re-reads the job after the terminal observation so a newer attempt's artifact wins", async () => {
    // Same transition-between-reads race on the completed path: the first
    // snapshot's returnvalue belongs to attempt A; the reread returns the
    // newer attempt B's artifact result.
    const staleRead = job({
      jobId: "job-1",
      state: "completed",
      returnvalue: { artifactUrl: "/pdfs/job-1.pdf", checksum: "sha-A" },
    });
    const freshRead = job({
      jobId: "job-1",
      state: "completed",
      returnvalue: { artifactUrl: "/pdfs/job-1.pdf", checksum: "sha-B" },
    });
    const loaderResults: unknown[] = [];
    const reconcileTerminalState = recordingReconcile(loaderResults);
    const queue = {
      getJobs: vi
        .fn()
        .mockResolvedValue([job({ jobId: "job-1", state: "completed" })]),
      getJob: vi
        .fn()
        .mockResolvedValueOnce(staleRead)
        .mockResolvedValue(freshRead),
    } as unknown as Queue;
    const scheduler = new PdfExportReconciliationScheduler(
      service({ reconcileTerminalState }),
      { get: () => queue },
    );

    await scheduler.runOnce();

    expect(queue.getJob).toHaveBeenCalledTimes(2);
    expect(loaderResults).toEqual([
      {
        jobId: "job-1",
        reportId: "report-1",
        requestedBy: "user-1",
        generation: 1,
        status: "completed",
        artifactUrl: "/pdfs/job-1.pdf",
        checksum: "sha-B",
      },
    ]);
  });

  it("hands the orphan scan a probe for the generation-scoped queue job", async () => {
    let probe: OrphanQueueProbe | undefined;
    const scanOrphanedPendingExports = vi
      .fn<ScanOrphanedPendingExports>()
      .mockImplementation((hasQueueJob) => {
        probe = hasQueueJob;
        return Promise.resolve();
      });
    const queue = queueWith(
      [],
      new Map([["job-9-g4", job({ jobId: "job-9", generation: 4 })]]),
    );
    const scheduler = new PdfExportReconciliationScheduler(
      service({ scanOrphanedPendingExports }),
      { get: () => queue },
    );

    await scheduler.runOnce();

    // One delegation per pass — the service owns the keyset paging; the
    // scheduler never buffers or iterates candidate rows itself.
    expect(scanOrphanedPendingExports).toHaveBeenCalledTimes(1);
    if (!probe) {
      throw new Error("the orphan scan did not receive the queue probe");
    }
    await expect(probe({ jobId: "job-9", generation: 4 })).resolves.toBe(true);
    expect(queue.getJob).toHaveBeenCalledWith("job-9-g4");
    // Confirmed absence answers false — quarantining the row is the service's
    // locked write, not the probe's.
    await expect(probe({ jobId: "absent", generation: 1 })).resolves.toBe(
      false,
    );
    expect(queue.getJob).toHaveBeenCalledWith("absent-g1");
  });

  it("propagates a probe Redis error to the service instead of answering absence", async () => {
    let probe: OrphanQueueProbe | undefined;
    const scanOrphanedPendingExports = vi
      .fn<ScanOrphanedPendingExports>()
      .mockImplementation((hasQueueJob) => {
        probe = hasQueueJob;
        return Promise.resolve();
      });
    const queue = {
      getJobs: vi.fn().mockResolvedValue([]),
      getJob: vi.fn().mockRejectedValue(new Error("Redis timeout")),
    } as unknown as Queue;
    const scheduler = new PdfExportReconciliationScheduler(
      service({ scanOrphanedPendingExports }),
      { get: () => queue },
    );

    await scheduler.runOnce();

    if (!probe) {
      throw new Error("the orphan scan did not receive the queue probe");
    }
    // An unknown queue outcome must reach the service's skip-and-log path —
    // the probe can never convert it into absence.
    await expect(probe({ jobId: "job-1", generation: 1 })).rejects.toThrow(
      "Redis timeout",
    );
  });

  it("surfaces an orphan scan failure through runOnce like the terminal pass", async () => {
    const scanOrphanedPendingExports = vi
      .fn<ScanOrphanedPendingExports>()
      .mockRejectedValue(new Error("scan store unavailable"));
    const queue = queueWith([]);
    const scheduler = new PdfExportReconciliationScheduler(
      service({ scanOrphanedPendingExports }),
      { get: () => queue },
    );

    await expect(scheduler.runOnce()).rejects.toThrow("scan store unavailable");
  });
});
