import {
  type AppLocale,
  type AssembledReport,
  DEFAULT_LOCALE,
  type PdfExportJob,
  pdfExportJobSchema,
  type UserSession,
} from "@weeklyreport/shared";

import { type AppLogger, createNullLogger } from "../../../lib/logger/logger.js";
import { NOOP_PDF_EXPORT_TELEMETRY } from "../../../test-utils/pdf-export.js";
import {
  type PdfExportEnqueuer,
  type PdfExportJobIdentity,
  type PdfExportRepository,
  type PdfExportTelemetry,
  type PdfExportTerminalState,
} from "../pdf-export/pdf-export.ports.js";
import { createMemoryRepository } from "./pdf-export.memory-repository.fixtures.js";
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

export interface PdfExportServiceTransport {
  readonly queue?: PdfExportEnqueuer;
  readonly telemetry?: PdfExportTelemetry;
}

export function createPdfExportService(
  repository: PdfExportRepository,
  logger: AppLogger = createNullLogger(),
  transport: PdfExportServiceTransport = {},
): PdfExportService {
  const { queue = NOOP_PDF_QUEUE, telemetry = NOOP_PDF_EXPORT_TELEMETRY } = transport;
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
  return createMemoryRepository({
    readableReport: () => (canRead ? structuredClone(report) : null),
    onCreate: (requestedBy, jobId) => {
      if (capture) {
        Object.assign(capture, { lastRequestedBy: requestedBy, lastCreatedJobId: jobId });
      }
    },
    onLockEvent: (event) => capture?.events?.push(event),
  });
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
    { requestedBy: requesterSession.userId, publicationSnapshot: publishedReport, locale },
  );
}
