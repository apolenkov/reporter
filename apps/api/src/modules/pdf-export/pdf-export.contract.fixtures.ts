import type {
  AssembledReport,
  PdfExportJob,
  PublishedReportSnapshot,
  UserSession,
} from "@weeklyreport/shared";

import { type AppLogger, createNullLogger } from "../../lib/logger.js";
import { NOOP_PDF_EXPORT_TELEMETRY } from "../../test-utils/pdf-export.js";
import { PdfExportStateConflictError } from "./pdf-export.job-state.js";
import {
  type PdfExportEnqueuer,
  type PdfExportJobRecord,
  type PdfExportLockedJobWrites,
  type PdfExportPendingCandidate,
  type PdfExportPendingCursor,
  type PdfExportRepository,
  type PdfExportTelemetry,
} from "./pdf-export.ports.js";
import { PdfExportService } from "./pdf-export.service";

export const reportId = "22222222-2222-4222-8222-222222222222";

export const unknownReportId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

export const TEST_PDF_SECRET = "test-pdf-export-secret-at-least-32-chars";

const NOOP_PDF_QUEUE: PdfExportEnqueuer = {
  enqueue: () => Promise.resolve(),
};

export function createPdfExportService(
  repository: PdfExportRepository,
  logger: AppLogger = createNullLogger(),
  queue: PdfExportEnqueuer = NOOP_PDF_QUEUE,
  telemetry: PdfExportTelemetry = NOOP_PDF_EXPORT_TELEMETRY,
): PdfExportService {
  return new PdfExportService(repository, logger, queue, telemetry, {
    // An absent URL remains invalid for the required-value contract test.
    PDF_BASE_URL: process.env.PDF_BASE_URL ?? "",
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

export function sessionFor(userId: string): UserSession {
  return { ...requesterSession, userId };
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
  canRead = true,
): PdfExportRepository {
  const jobs = new Map<string, PdfExportJobRecord>();
  let lockChain: Promise<unknown> = Promise.resolve();

  function runLockedExportJob<T>(
    jobId: string,
    run: (
      job: PdfExportJobRecord | null,
      writes: PdfExportLockedJobWrites,
    ) => Promise<T>,
  ): Promise<T> {
    const execute = async (): Promise<T> => {
      const snapshot = jobs.get(jobId);
      const backup = snapshot ? structuredClone(snapshot) : undefined;
      const writes: PdfExportLockedJobWrites = {
        markFailed: (generation: number, _error: string) => {
          const current = jobs.get(jobId);
          if (
            current?.status === "queued" &&
            current.generation === generation
          ) {
            jobs.set(jobId, {
              ...current,
              status: "failed",
              artifactUrl: null,
              checksum: null,
            });
          }
          return Promise.resolve();
        },
        markCompleted: (
          generation: number,
          artifactUrl: string,
          checksum: string,
        ) => {
          const current = jobs.get(jobId);
          if (
            current?.status !== "queued" ||
            current.generation !== generation
          ) {
            return Promise.reject(
              new Error(`PDF export job ${jobId} is not pending.`),
            );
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
          if (
            current?.status !== "queued" ||
            current.generation !== generation
          ) {
            return Promise.reject(
              new Error(`PDF export job ${jobId} is not pending.`),
            );
          }
          jobs.set(jobId, { ...current, status: "recovery_required" });
          return Promise.resolve();
        },
        advanceGeneration: (expectedGeneration: number) => {
          const current = jobs.get(jobId);
          if (
            (current?.status !== "failed" &&
              current?.status !== "recovery_required") ||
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
    };
    const result = lockChain.then(execute);
    lockChain = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  return {
    getPublishedReportForExport(id: string) {
      return Promise.resolve(
        canRead && id === report?.reportId ? structuredClone(report) : null,
      );
    },
    getPublishedReportForJob() {
      return Promise.resolve(null as PublishedReportSnapshot | null);
    },
    createExportJob(job: PdfExportJob, requestedBy: string) {
      jobs.set(job.jobId, {
        ...structuredClone(job),
        requestedBy,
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
      if (
        current?.status === "queued" &&
        current.generation === job.generation
      ) {
        const completed: PdfExportJobRecord = {
          ...structuredClone(job),
          requestedBy: current.requestedBy,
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
        new PdfExportStateConflictError(
          job.jobId,
          current?.status ?? "missing",
        ),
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
            a.requestedAt.getTime() - b.requestedAt.getTime() ||
            a.jobId.localeCompare(b.jobId),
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
