// In-memory stand-in for the Prisma export repository, shared by the service and
// contract fixtures.
import {
  type AssembledReport,
  DEFAULT_LOCALE,
  type PdfExportJob,
  type PublishedReportSnapshot,
} from "@weeklyreport/shared";

import { PdfExportStateConflictError } from "../pdf-export/pdf-export.job-state.js";
import {
  type PdfExportJobRecord,
  type PdfExportJobRequest,
  type PdfExportLockedJobWrites,
  type PdfExportPendingCandidate,
  type PdfExportPendingCursor,
  type PdfExportRepository,
} from "../pdf-export/pdf-export.ports.js";

export interface MemoryRepositoryHooks {
  readonly readableReport: (reportId: string) => AssembledReport | null;
  readonly onCreate?: (requestedBy: string, jobId: string) => void;
  readonly onLockEvent?: (event: "lock:acquire" | "lock:release") => void;
}

type JobStore = Map<string, PdfExportJobRecord>;

const pendingAt = (
  jobs: JobStore,
  jobId: string,
  generation: number,
): PdfExportJobRecord | undefined => {
  const current = jobs.get(jobId);
  return current?.status === "queued" && current.generation === generation ? current : undefined;
};

const notPending = (jobId: string): Error => new Error(`PDF export job ${jobId} is not pending.`);

const markFailedWrite =
  (jobs: JobStore, jobId: string): PdfExportLockedJobWrites["markFailed"] =>
  (generation) => {
    const current = pendingAt(jobs, jobId, generation);
    if (current) {
      jobs.set(jobId, { ...current, status: "failed", artifactUrl: null, checksum: null });
    }
    return Promise.resolve();
  };

const markCompletedWrite =
  (jobs: JobStore, jobId: string): PdfExportLockedJobWrites["markCompleted"] =>
  (generation, artifactUrl, checksum) => {
    const current = pendingAt(jobs, jobId, generation);
    if (!current) {
      return Promise.reject(notPending(jobId));
    }
    const completed: PdfExportJobRecord = {
      ...current,
      status: "completed",
      artifactUrl,
      checksum,
      completedAt: new Date(),
    };
    jobs.set(jobId, completed);
    return Promise.resolve(structuredClone(completed));
  };

const markRecoveryRequiredWrite =
  (jobs: JobStore, jobId: string): PdfExportLockedJobWrites["markRecoveryRequired"] =>
  (generation) => {
    const current = pendingAt(jobs, jobId, generation);
    if (!current) {
      return Promise.reject(notPending(jobId));
    }
    jobs.set(jobId, { ...current, status: "recovery_required" });
    return Promise.resolve();
  };

const advanceGenerationWrite =
  (jobs: JobStore, jobId: string): PdfExportLockedJobWrites["advanceGeneration"] =>
  (expectedGeneration) => {
    const current = jobs.get(jobId);
    if (
      (current?.status !== "failed" && current?.status !== "recovery_required") ||
      current.generation !== expectedGeneration
    ) {
      return Promise.reject(
        new Error(`PDF export job ${jobId} is not retryable at generation ${expectedGeneration}.`),
      );
    }
    jobs.set(jobId, {
      ...current,
      status: "queued",
      generation: expectedGeneration + 1,
      artifactUrl: null,
      checksum: null,
    });
    return Promise.resolve();
  };

const lockedWrites = (jobs: JobStore, jobId: string): PdfExportLockedJobWrites => ({
  markFailed: markFailedWrite(jobs, jobId),
  markCompleted: markCompletedWrite(jobs, jobId),
  markRecoveryRequired: markRecoveryRequiredWrite(jobs, jobId),
  advanceGeneration: advanceGenerationWrite(jobs, jobId),
});

const restoreJob = (
  jobs: JobStore,
  jobId: string,
  backup: PdfExportJobRecord | undefined,
): void => {
  if (backup === undefined) {
    jobs.delete(jobId);
  } else {
    jobs.set(jobId, backup);
  }
};

// A rejected callback restores the pre-transaction row like a rollback.
async function runWithRollback<T>(
  jobs: JobStore,
  jobId: string,
  run: (job: PdfExportJobRecord | null, writes: PdfExportLockedJobWrites) => Promise<T>,
): Promise<T> {
  const snapshot = jobs.get(jobId);
  const backup = snapshot ? structuredClone(snapshot) : undefined;
  try {
    return await run(snapshot ? structuredClone(snapshot) : null, lockedWrites(jobs, jobId));
  } catch (error) {
    restoreJob(jobs, jobId, backup);
    throw error;
  }
}

// Serializes lock holders in arrival order like FOR UPDATE does.
function serializedLock(
  jobs: JobStore,
  onLockEvent: MemoryRepositoryHooks["onLockEvent"],
): PdfExportRepository["runLockedExportJob"] {
  let lockChain: Promise<unknown> = Promise.resolve();
  return <T>(
    jobId: string,
    run: (job: PdfExportJobRecord | null, writes: PdfExportLockedJobWrites) => Promise<T>,
  ): Promise<T> => {
    const execute = async (): Promise<T> => {
      onLockEvent?.("lock:acquire");
      try {
        return await runWithRollback(jobs, jobId, run);
      } finally {
        onLockEvent?.("lock:release");
      }
    };
    const result = lockChain.then(execute);
    lockChain = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}

const createJob =
  (jobs: JobStore, onCreate: MemoryRepositoryHooks["onCreate"]) =>
  (job: PdfExportJob, request: PdfExportJobRequest): Promise<PdfExportJob> => {
    const { requestedBy, locale = DEFAULT_LOCALE } = request;
    onCreate?.(requestedBy, job.jobId);
    jobs.set(job.jobId, { ...structuredClone(job), requestedBy, locale });
    return Promise.resolve(structuredClone(job));
  };

// Mirrors the repository's pending+generation CAS: a completion wins only while
// the row is queued at the claimed generation; an identical completed artifact
// reads back as an idempotent success.
const saveCompletion =
  (jobs: JobStore) =>
  (job: PdfExportJob): Promise<PdfExportJob> => {
    const pending = pendingAt(jobs, job.jobId, job.generation);
    if (pending) {
      const completed: PdfExportJobRecord = {
        ...structuredClone(job),
        requestedBy: pending.requestedBy,
        locale: pending.locale,
      };
      jobs.set(job.jobId, completed);
      return Promise.resolve(structuredClone(completed));
    }
    const current = jobs.get(job.jobId);
    if (
      current?.status === "completed" &&
      current.artifactUrl === job.artifactUrl &&
      current.checksum === job.checksum
    ) {
      return Promise.resolve(structuredClone(current));
    }
    return Promise.reject(new PdfExportStateConflictError(job.jobId, current?.status ?? "missing"));
  };

const isPendingPast = (
  job: PdfExportJobRecord,
  bound: Date,
  cursor: PdfExportPendingCursor | null,
): boolean =>
  job.status === "queued" &&
  job.requestedAt <= bound &&
  (cursor === null ||
    job.requestedAt > cursor.createdAt ||
    (job.requestedAt.getTime() === cursor.createdAt.getTime() && job.jobId > cursor.jobId));

const listPending =
  (jobs: JobStore): PdfExportRepository["listPendingExportCandidates"] =>
  (bound, cursor, limit): Promise<PdfExportPendingCandidate[]> => {
    const matched = [...jobs.values()]
      .filter((job) => isPendingPast(job, bound, cursor))
      .sort(
        (a, b) =>
          a.requestedAt.getTime() - b.requestedAt.getTime() || a.jobId.localeCompare(b.jobId),
      )
      .slice(0, limit)
      .map((job) => ({
        jobId: job.jobId,
        generation: job.generation,
        createdAt: job.requestedAt,
      }));
    return Promise.resolve(matched);
  };

export function createMemoryRepository(hooks: MemoryRepositoryHooks): PdfExportRepository {
  const jobs: JobStore = new Map();
  return {
    getPublishedReportForExport(id: string) {
      return Promise.resolve(hooks.readableReport(id));
    },
    getPublishedReportForJob() {
      return Promise.resolve<PublishedReportSnapshot | null>(null);
    },
    createExportJob: createJob(jobs, hooks.onCreate),
    getOrganizationTimeZone() {
      return Promise.resolve("Europe/Moscow");
    },
    getExportJob(jobId: string) {
      const job = jobs.get(jobId);
      return Promise.resolve(job ? structuredClone(job) : null);
    },
    saveExportJob: saveCompletion(jobs),
    markExportFailed(jobId: string, generation: number) {
      const job = pendingAt(jobs, jobId, generation);
      if (job) {
        jobs.set(jobId, { ...job, status: "failed" });
      }
      return Promise.resolve();
    },
    listPendingExportCandidates: listPending(jobs),
    runLockedExportJob: serializedLock(jobs, hooks.onLockEvent),
  };
}
