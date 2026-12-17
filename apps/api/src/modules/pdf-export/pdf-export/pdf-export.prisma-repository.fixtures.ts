import { type PdfExportJob } from "@weeklyreport/shared";
import { expect } from "vitest";

import { withDomainErrorMapping } from "../../../infrastructure/trpc/trpc/trpc.error-mapper.js";

export const REPORT_ID = "659b2767-0f86-41e2-b025-49730ca010e4";

export const AUTHOR_ID = "6f99661a-cac6-4d06-bf08-2a14cced554d";

export const EXPORT_JOB_ID = "759b2767-0f86-41e2-b025-49730ca010e4";

const EXPORT_CREATED_AT = new Date("2026-06-09T00:00:00Z");

export const EXPORT_ARTIFACT_URL = `/pdfs/${EXPORT_JOB_ID}.pdf`;

// a broken stored invariant is an internal fault, never a
// row-removed NOT_FOUND; the client gets the masked internal error.
export async function expectMaskedInternal(run: () => Promise<unknown>): Promise<void> {
  await expect(withDomainErrorMapping(run)).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
    message: "Unexpected error",
  });
}

export const publishedSnapshot = {
  reportId: REPORT_ID,
  periodStart: "2026-06-01",
  periodEnd: "2026-06-07",
  deadline: "2026-06-08",
  status: "published",
  publishedAt: "2026-06-09T00:00:00.000Z",
  publishedById: AUTHOR_ID,
  publishedByName: "Head",
  portfolioOverview: {
    status: "green",
    totals: { green: 0, yellow: 0, red: 0 },
  },
  sections: [],
} as const;

export interface PdfExportRow {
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

export function exportRow(overrides: Partial<PdfExportRow> = {}): PdfExportRow {
  return {
    id: EXPORT_JOB_ID,
    reportId: REPORT_ID,
    status: "pending",
    generation: 1,
    locale: "ru",
    templateVersion: "phase-2-pdf-v1",
    filePath: null,
    checksum: null,
    error: null,
    requestedBy: AUTHOR_ID,
    createdAt: EXPORT_CREATED_AT,
    updatedAt: EXPORT_CREATED_AT,
    ...overrides,
  };
}

export function completedExportJob(overrides: Partial<PdfExportJob> = {}): PdfExportJob {
  return {
    jobId: EXPORT_JOB_ID,
    reportId: REPORT_ID,
    status: "completed",
    generation: 1,
    requestedAt: EXPORT_CREATED_AT,
    completedAt: EXPORT_CREATED_AT,
    checksum: "checksum-a",
    templateVersion: "phase-2-pdf-v1",
    artifactUrl: EXPORT_ARTIFACT_URL,
    ...overrides,
  };
}

// Mirrors the repository's CAS where-clauses: `status` is either a single
// value or an `{ in: [...] }` set, and `generation` is an optional conjunct.
export function matchesCasWhere(
  current: PdfExportRow,
  where: {
    id: string;
    status: string | { in: string[] };
    generation?: number;
  },
): boolean {
  if (current.id !== where.id) return false;
  if (where.generation !== undefined && current.generation !== where.generation) {
    return false;
  }
  return typeof where.status === "string"
    ? current.status === where.status
    : where.status.in.includes(current.status);
}
