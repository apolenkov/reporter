import type { AssembledReport, UserSession } from "@weeklyreport/shared";

import { type AppLogger, createNullLogger } from "../../lib/logger/logger.js";
import { NOOP_PDF_EXPORT_TELEMETRY } from "../../test-utils/pdf-export.js";
import { type PdfExportEnqueuer, type PdfExportRepository } from "./pdf-export/pdf-export.ports.js";
import { createMemoryRepository } from "./pdf-export-2/pdf-export.memory-repository.fixtures.js";
import { PdfExportService } from "./pdf-export-2/pdf-export.service";
import type { PdfExportServiceTransport } from "./pdf-export-2/pdf-export.service.fixtures.js";

export const reportId = "22222222-2222-4222-8222-222222222222";

export const unknownReportId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

export const TEST_PDF_SECRET = "test-pdf-export-secret-at-least-32-chars";

const NOOP_PDF_QUEUE: PdfExportEnqueuer = {
  enqueue: () => Promise.resolve(),
};

export function createPdfExportService(
  repository: PdfExportRepository,
  logger: AppLogger = createNullLogger(),
  transport: PdfExportServiceTransport = {},
): PdfExportService {
  const { queue = NOOP_PDF_QUEUE, telemetry = NOOP_PDF_EXPORT_TELEMETRY } = transport;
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
  return createMemoryRepository({
    readableReport: (id) => (canRead && id === report?.reportId ? structuredClone(report) : null),
  });
}
