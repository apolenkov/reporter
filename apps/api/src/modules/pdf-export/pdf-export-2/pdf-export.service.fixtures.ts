import {
  type AppLocale,
  type AssembledReport,
  DEFAULT_LOCALE,
  type PdfExportJob,
  pdfExportJobSchema,
  type PublishedReportSnapshot,
  type UserSession,
} from "@weeklyreport/shared";

import { type AppLogger, createNullLogger } from "../../../lib/logger/logger.js";
import { NOOP_PDF_EXPORT_TELEMETRY } from "../../../test-utils/pdf-export.js";
import { PdfExportStateConflictError } from "../pdf-export/pdf-export.job-state.js";
import {
  type PdfExportEnqueuer,
  type PdfExportJobIdentity,
  type PdfExportJobRecord,
  type PdfExportLockedJobWrites,
  type PdfExportPendingCandidate,
  type PdfExportPendingCursor,
  type PdfExportRepository,
  type PdfExportTelemetry,
  type PdfExportTerminalState,
} from "../pdf-export/pdf-export.ports.js";
import { PdfExportService } from "./pdf-export.service";
import { verifyPdfExportToken as verifyPdfExportTokenImpl } from "./pdf-export.token";
import type { PdfExportTokenClaims } from "./pdf-export.token.js";

export const reportId = "22222222-2222-4222-8222-222222222222";

export const TEST_PDF_SECRET = "test-pdf-export-secret-at-least-32-chars";

const NOOP_PDF_QUEUE: PdfExportEnqueuer = {
  enqueue: () => Promise.resolve(),
};

export const verifyPdfExportToken = (token: string): PdfExportTokenClaims =>
  verifyPdfExportTokenImpl(token, process.env.PDF_EXPORT_JWT_SECRET);

export function createPdfExportService(
  repository: PdfExportRepository,
  logger: AppLogger = createNullLogger(),
  queue: PdfExportEnqueuer = NOOP_PDF_QUEUE,
  telemetry: PdfExportTelemetry = NOOP_PDF_EXPORT_TELEMETRY,
): PdfExportService {
  return new PdfExportService(repository, logger, queue, telemetry, {
    PDF_BASE_URL: process.env.PDF_BASE_URL ?? "http://localhost:3000",
    PDF_EXPORT_JWT_SECRET: process.env.PDF_EXPORT_JWT_SECRET ?? TEST_PDF_SECRET,
  });
}

export const requesterSession: UserSession = {
  userId: "00000000-0000-4000-8000-00000000aaaa",
  email: "head@test.local",
  name: "Head",
  role: "head",
  activeReportId: reportId,
  activeReportSectionId: null,
  reportingGroupId: "00000000-0000-4000-8000-000000000301",
};

export function sessionFor(userId: string, role: UserSession["role"] = "head"): UserSession {
  return { ...requesterSession, userId, role };
}

export const publishedReport: AssembledReport = {
  reportId,
  periodStart: new Date("2026-04-06T00:00:00.000Z"),
  periodEnd: new Date("2026-04-12T23:59:59.000Z"),
  deadline: new Date("2026-04-10T15:00:00.000Z"),
  status: "published",
  publishedAt: new Date("2026-04-09T14:00:00.000Z"),
  publishedById: "00000000-0000-4000-8000-000000000001",
  publishedByName: "Department Head",
  portfolioOverview: {
    status: "yellow",
    totals: { green: 1, yellow: 2, red: 0 },
  },
  sections: [],
};

export const draftReport: AssembledReport = {
  ...publishedReport,
  status: "draft",
  publishedAt: null,
  publishedById: null,
  publishedByName: null,
};

export function createRepository(
  report: AssembledReport | null,
  capture?: {
    lastRequestedBy?: string;
    lastCreatedJobId?: string;
    events?: string[];
  },
  canRead = true,
): PdfExportRepository {
  const jobs = new Map<string, PdfExportJobRecord>();
  // Serializes lock holders in arrival order like FOR UPDATE does; a rejected
  // callback restores the pre-transaction row like a rollback.
  let lockChain: Promise<unknown> = Promise.resolve();

  function runLockedExportJob<T>(
    jobId: string,
    run: (job: PdfExportJobRecord | null, writes: PdfExportLockedJobWrites) => Promise<T>,
  ): Promise<T> {
    const execute = async (): Promise<T> => {
      capture?.events?.push("lock:acquire");
      try {
        const snapshot = jobs.get(jobId);
        const backup = snapshot ? structuredClone(snapshot) : undefined;
        const writes: PdfExportLockedJobWrites = {
          markFailed: (generation: number, _error: string) => {
            const current = jobs.get(jobId);
            if (current?.status === "queued" && current.generation === generation) {
              jobs.set(jobId, {
                ...current,
                status: "failed",
                artifactUrl: null,
                checksum: null,
              });
            }
            return Promise.resolve();
          },
          markCompleted: (generation: number, artifactUrl: string, checksum: string) => {
            const current = jobs.get(jobId);
            if (current?.status !== "queued" || current.generation !== generation) {
              return Promise.reject(new Error(`PDF export job ${jobId} is not pending.`));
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
          },
          markRecoveryRequired: (generation: number) => {
            const current = jobs.get(jobId);
            if (current?.status !== "queued" || current.generation !== generation) {
              return Promise.reject(new Error(`PDF export job ${jobId} is not pending.`));
            }
            jobs.set(jobId, { ...current, status: "recovery_required" });
            return Promise.resolve();
          },
          advanceGeneration: (expectedGeneration: number) => {
            const current = jobs.get(jobId);
            if (
              (current?.status !== "failed" && current?.status !== "recovery_required") ||
              current.generation !== expectedGeneration
            ) {
              return Promise.reject(
                new Error(
                  `PDF export job ${jobId} is not retryable at generation ${expectedGeneration}.`,
                ),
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
          },
        };
        try {
          return await run(snapshot ? structuredClone(snapshot) : null, writes);
        } catch (error) {
          if (backup === undefined) {
            jobs.delete(jobId);
          } else {
            jobs.set(jobId, backup);
          }
          throw error;
        }
      } finally {
        capture?.events?.push("lock:release");
      }
    };
    const result = lockChain.then(execute);
    lockChain = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  return {
    getPublishedReportForExport() {
      return Promise.resolve(canRead ? structuredClone(report) : null);
    },
    getPublishedReportForJob() {
      return Promise.resolve(null as PublishedReportSnapshot | null);
    },
    createExportJob(
      job: PdfExportJob,
      requestedBy: string,
      _snapshot: AssembledReport,
      locale: AppLocale = DEFAULT_LOCALE,
    ) {
      if (capture) {
        capture.lastRequestedBy = requestedBy;
        capture.lastCreatedJobId = job.jobId;
      }
      jobs.set(job.jobId, {
        ...structuredClone(job),
        requestedBy,
        locale,
      });
      return Promise.resolve(structuredClone(job));
    },
    getExportJob(jobId: string) {
      const job = jobs.get(jobId);
      return Promise.resolve(job ? structuredClone(job) : null);
    },
    saveExportJob(job: PdfExportJob) {
      // Mirrors the repository's pending+generation CAS: a completion wins
      // only while the row is queued at the claimed generation; an identical
      // completed artifact reads back as an idempotent success.
      const current = jobs.get(job.jobId);
      if (current?.status === "queued" && current.generation === job.generation) {
        const completed: PdfExportJobRecord = {
          ...structuredClone(job),
          requestedBy: current.requestedBy,
          locale: current.locale,
        };
        jobs.set(job.jobId, completed);
        return Promise.resolve(structuredClone(completed));
      }
      if (
        current?.status === "completed" &&
        current.artifactUrl === job.artifactUrl &&
        current.checksum === job.checksum
      ) {
        return Promise.resolve(structuredClone(current));
      }
      return Promise.reject(
        new PdfExportStateConflictError(job.jobId, current?.status ?? "missing"),
      );
    },
    markExportFailed(jobId: string, generation: number, _error: string) {
      const job = jobs.get(jobId);
      if (job?.status === "queued" && job.generation === generation) {
        jobs.set(jobId, { ...job, status: "failed" as const });
      }
      return Promise.resolve();
    },
    listPendingExportCandidates(
      bound: Date,
      cursor: PdfExportPendingCursor | null,
      limit: number,
    ): Promise<PdfExportPendingCandidate[]> {
      const matched = [...jobs.values()]
        .filter(
          (job) =>
            job.status === "queued" &&
            job.requestedAt <= bound &&
            (cursor === null ||
              job.requestedAt > cursor.createdAt ||
              (job.requestedAt.getTime() === cursor.createdAt.getTime() &&
                job.jobId > cursor.jobId)),
        )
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
    },
    runLockedExportJob,
  };
}

export async function getCounterValue(
  counter: {
    get(): Promise<{
      values: { value: number; labels: Record<string, unknown> }[];
    }>;
  },
  labels: Record<string, string>,
): Promise<number> {
  const snapshot = await counter.get();
  const match = snapshot.values.find((entry) =>
    Object.entries(labels).every(([k, v]) => String(entry.labels[k]) === v),
  );
  return match?.value ?? 0;
}

export const exportIdentity = (job: PdfExportJob): PdfExportJobIdentity => ({
  jobId: job.jobId,
  reportId: job.reportId,
  requestedBy: requesterSession.userId,
  generation: job.generation,
});

export const terminalState = (
  job: PdfExportJob,
  state: Pick<PdfExportTerminalState, "status"> & Partial<PdfExportTerminalState>,
): PdfExportTerminalState => ({ ...exportIdentity(job), ...state });

// Orphan-scan fixtures are aged far beyond the 15-minute orphan threshold.
const AGED_REQUESTED_AT = new Date("2026-04-01T00:00:00.000Z");

export function seedExportJob(
  repository: PdfExportRepository,
  overrides: Partial<PdfExportJob> = {},
  locale: AppLocale = DEFAULT_LOCALE,
): Promise<PdfExportJob> {
  return repository.createExportJob(
    pdfExportJobSchema.parse({
      jobId: crypto.randomUUID(),
      reportId,
      status: "queued",
      generation: 1,
      requestedAt: AGED_REQUESTED_AT,
      completedAt: null,
      checksum: null,
      templateVersion: "phase-2-pdf-v1",
      artifactUrl: null,
      ...overrides,
    }),
    requesterSession.userId,
    publishedReport,
    locale,
  );
}
