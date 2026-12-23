import type { PublishedReportSnapshot } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { PdfExportDomainError } from "../pdf-export/pdf-export.job-state.js";
import type { PdfExportRepository } from "../pdf-export/pdf-export.ports.js";
import { reportId } from "./pdf-export.service.fixtures.js";
import { createPdfExportService } from "./pdf-export.service.fixtures.js";

const START = new Date("2026-12-21T00:00:00.000Z");
const END = new Date("2026-12-27T23:59:59.000Z");
const JOB_ID = "759b2767-0f86-41e2-b025-49730ca010e4";

function makeRepository(
  snapshot: Pick<PublishedReportSnapshot, "reportId" | "periodStart" | "periodEnd"> | null,
): PdfExportRepository {
  return {
    getPublishedReportForJob: vi.fn().mockResolvedValue(snapshot),
  } as unknown as PdfExportRepository;
}

describe("PdfExportService.getPdfRenderPeriod", () => {
  it("returns the frozen period bounds for the job's report", async () => {
    const repository = makeRepository({ reportId, periodStart: START, periodEnd: END });
    const service = createPdfExportService(repository);

    await expect(service.getPdfRenderPeriod(JOB_ID, reportId)).resolves.toEqual({
      periodStart: START,
      periodEnd: END,
    });
    expect(repository.getPublishedReportForJob).toHaveBeenCalledExactlyOnceWith(JOB_ID);
  });

  it("rejects a missing snapshot", async () => {
    const service = createPdfExportService(makeRepository(null));

    await expect(service.getPdfRenderPeriod(JOB_ID, reportId)).rejects.toBeInstanceOf(
      PdfExportDomainError,
    );
  });

  it("rejects a snapshot belonging to another report", async () => {
    const repository = makeRepository({
      reportId: "00000000-0000-4000-8000-000000000099",
      periodStart: START,
      periodEnd: END,
    });
    const service = createPdfExportService(repository);

    await expect(service.getPdfRenderPeriod(JOB_ID, reportId)).rejects.toBeInstanceOf(
      PdfExportDomainError,
    );
  });
});
