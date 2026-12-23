import { pdfExportJobSchema } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger.js";
import { createNullAuditLogger } from "../../../test-utils/audit-logger.js";
import { createStubAppRouterDeps } from "../../../test-utils/prisma-test-helper/stub-app-router-deps.js";
import { createAppRouter } from "../trpc/trpc.router.js";

const REPORT_ID = "22222222-2222-4222-8222-222222222222";
const JOB_ID = "44444444-4444-4444-8444-444444444444";
const HEAD_USER_ID = "33333333-3333-4333-8333-333333333333";

function buildHeadCaller() {
  const requestPdfExport = vi.fn(() =>
    Promise.resolve(
      pdfExportJobSchema.parse({
        jobId: JOB_ID,
        reportId: REPORT_ID,
        status: "queued",
        generation: 1,
        requestedAt: new Date("2026-04-14T00:00:00.000Z"),
        completedAt: null,
        checksum: null,
        templateVersion: "phase-2-pdf-v1",
        artifactUrl: null,
      }),
    ),
  );

  const deps = createStubAppRouterDeps({
    pdfExportService: { requestPdfExport },
  });

  const session = {
    userId: HEAD_USER_ID,
    email: "head@test.local",
    name: "Head User",
    role: "head" as const,
    activeReportId: REPORT_ID,
    activeReportSectionId: null,
  };

  const caller = createAppRouter(deps).createCaller({
    session,
    logger: createNullLogger(),
    auditLogger: createNullAuditLogger(),
    ip: "test-ip",
    isPdfExport: false,
    pdfReportId: null,
  });

  return { caller, requestPdfExport, session };
}

describe("pdfExport.request router locale contract", () => {
  it("defaults locale to ru when omitted", async () => {
    const { caller, requestPdfExport, session } = buildHeadCaller();

    await caller.pdfExport.request({ reportId: REPORT_ID });

    expect(requestPdfExport).toHaveBeenCalledExactlyOnceWith(REPORT_ID, session, {
      requestedByRole: "head",
      locale: "ru",
    });
  });

  it("forwards explicit en locale to PdfExportService", async () => {
    const { caller, requestPdfExport, session } = buildHeadCaller();

    await caller.pdfExport.request({ reportId: REPORT_ID, locale: "en" });

    expect(requestPdfExport).toHaveBeenCalledExactlyOnceWith(REPORT_ID, session, {
      requestedByRole: "head",
      locale: "en",
    });
  });

  it.each(["de", "EN", "", "ru-RU"] as const)("rejects invalid locale %j", async (badLocale) => {
    const { caller, requestPdfExport } = buildHeadCaller();

    await expect(
      caller.pdfExport.request({ reportId: REPORT_ID, locale: badLocale as never }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(requestPdfExport).not.toHaveBeenCalled();
  });
});
