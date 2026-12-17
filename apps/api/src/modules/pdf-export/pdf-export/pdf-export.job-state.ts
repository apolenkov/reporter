import type { Prisma } from "@prisma/client";
import {
  type AppLocale,
  appLocaleSchema,
  type PdfExportJob,
  pdfExportJobSchema,
} from "@weeklyreport/shared";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import type { PdfExportJobRecord } from "./pdf-export.ports.js";

export class PdfExportDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfExportDomainError";
  }
}

export const pdfStatusToDb: Record<
  PdfExportJob["status"],
  "pending" | "completed" | "failed" | "recovery_required"
> = {
  queued: "pending",
  completed: "completed",
  failed: "failed",
  recovery_required: "recovery_required",
};

export const dbStatusToDomain: Record<string, PdfExportJob["status"]> = {
  pending: "queued",
  completed: "completed",
  failed: "failed",
  recovery_required: "recovery_required",
};

// A broken stored invariant, not a missing export: kept out of the domain
// error table so the client gets the masked internal error (C0520).
export class PdfExportIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfExportIntegrityError";
  }
}

export class UnsupportedPdfExportStatusError extends Error {
  constructor(status: string) {
    super(`Unsupported PDF export database status: ${status}`);
    this.name = "UnsupportedPdfExportStatusError";
  }
}

export class UnsupportedPdfExportLocaleError extends Error {
  constructor(locale: string) {
    super(`Unsupported PDF export database locale: ${locale}`);
    this.name = "UnsupportedPdfExportLocaleError";
  }
}

export class PdfExportStateConflictError extends Error {
  constructor(jobId: string, status: string) {
    super(
      `PDF export job ${jobId} is already in terminal state ${status}; completion was not applied.`,
    );
    this.name = "PdfExportStateConflictError";
  }
}

export interface PdfExportJobRow {
  id: string;
  reportId: string;
  status: string;
  generation: number;
  locale: string;
  templateVersion: string;
  filePath: string | null;
  checksum: string | null;
  error: string | null;
  requestedBy: string;
  publicationAt: Date;
  publicationSnapshot: unknown;
  createdAt: Date;
  updatedAt: Date;
}

// Columns a row-locked mutation needs: the durable identity, the lifecycle
// fields the writes may touch, and the read model's round-tripped metadata.
// The heavy publicationSnapshot/publicationAt payload is never selected here.
export interface LockedPdfExportJobRow {
  id: string;
  reportId: string;
  status: string;
  generation: number;
  locale: string;
  templateVersion: string;
  filePath: string | null;
  checksum: string | null;
  error: string | null;
  requestedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export type PdfExportDb = PrismaService | Prisma.TransactionClient;

export type CompletedPdfExportJob = PdfExportJob & {
  status: "completed";
  artifactUrl: string;
  checksum: string;
};

export function toDomainStatus(status: string): PdfExportJob["status"] {
  const domainStatus = dbStatusToDomain[status];
  if (domainStatus === undefined) {
    throw new UnsupportedPdfExportStatusError(status);
  }
  return domainStatus;
}

function toDomainLocale(locale: string): AppLocale {
  const parsed = appLocaleSchema.safeParse(locale);
  if (!parsed.success) {
    throw new UnsupportedPdfExportLocaleError(locale);
  }
  return parsed.data;
}

export function toExportJob(row: LockedPdfExportJobRow): PdfExportJobRecord {
  return {
    ...pdfExportJobSchema.parse({
      jobId: row.id,
      reportId: row.reportId,
      status: toDomainStatus(row.status),
      generation: row.generation,
      requestedAt: row.createdAt,
      completedAt: row.status === "completed" ? row.updatedAt : null,
      checksum: row.checksum,
      // The template stamped at creation round-trips; a later code release
      // must never relabel a persisted export with its own running version.
      templateVersion: row.templateVersion,
      artifactUrl: row.filePath,
    }),
    requestedBy: row.requestedBy,
    locale: toDomainLocale(row.locale),
  };
}

// The job row freezes its publication; a snapshot naming another report or
// publication time is a broken stored invariant.
export function assertJobPublication(
  jobId: string,
  row: { reportId: string; publicationAt: Date },
  snapshot: { reportId: string; publishedAt: Date },
): void {
  if (
    snapshot.reportId !== row.reportId ||
    snapshot.publishedAt.getTime() !== row.publicationAt.getTime()
  ) {
    throw new PdfExportIntegrityError(
      `PDF export job ${jobId} has an invalid publication snapshot.`,
    );
  }
}

export function assertValidCompletionJob(job: PdfExportJob): asserts job is CompletedPdfExportJob {
  if (job.status !== "completed" || job.artifactUrl === null) {
    throw new PdfExportDomainError(
      `PDF export completion requires completed status, artifact URL /pdfs/${job.jobId}.pdf, and a checksum.`,
    );
  }
  assertCanonicalArtifact(job.jobId, job.artifactUrl, job.checksum);
}

export function assertCanonicalArtifact(
  jobId: string,
  artifactUrl: string,
  checksum: string | null,
): asserts checksum is string {
  const expectedArtifactUrl = `/pdfs/${jobId}.pdf`;
  if (artifactUrl !== expectedArtifactUrl || checksum === null || checksum.trim() === "") {
    throw new PdfExportDomainError(
      `PDF export completion requires completed status, artifact URL ${expectedArtifactUrl}, and a checksum.`,
    );
  }
}

export function isIdenticalCompletedArtifact(
  row: LockedPdfExportJobRow,
  artifactUrl: string,
  checksum: string,
): boolean {
  return (
    row.status === "completed" &&
    row.error === null &&
    row.filePath === artifactUrl &&
    row.checksum === checksum
  );
}
