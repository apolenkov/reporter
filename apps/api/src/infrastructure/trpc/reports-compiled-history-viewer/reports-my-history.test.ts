import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger.js";
import { ReportSectionDomainError } from "../../../modules/report-sections/index.js";
import { createNullAuditLogger } from "../../../test-utils/audit-logger.js";
import { createStubAppRouterDeps } from "../../../test-utils/prisma-test-helper/stub-app-router-deps.js";
import { createAppRouter } from "../trpc/trpc.router.js";

// `reports.myHistory` delegates to ReportSectionsService.myHistory, threading
// the caller's userId through. The ordering/keyset guarantee lives in
// report-sections.my-history-query.test.ts.

function buildLeadCaller(myHistory: ReturnType<typeof vi.fn>) {
  const deps = createStubAppRouterDeps({
    reportSectionsService: { myHistory },
  });
  return createAppRouter(deps).createCaller({
    session: {
      userId: "44444444-4444-4444-8444-444444444444",
      email: "lead@test.local",
      name: "lead user",
      role: "lead",
      activeReportId: null,
      activeReportSectionId: null,
    },
    logger: createNullLogger(),
    auditLogger: createNullAuditLogger(),
    ip: "test-ip",
    isPdfExport: false,
    pdfReportId: null,
  });
}

describe("reports.myHistory — router delegation", () => {
  it("forwards the caller's userId to the service and returns its result", async () => {
    const myHistory = vi.fn(() =>
      Promise.resolve({ items: [], nextCursor: null, organizationTimeZone: "UTC" }),
    );
    const caller = buildLeadCaller(myHistory);

    const result = await caller.reports.myHistory({ limit: 20 });

    expect(result).toEqual({ items: [], nextCursor: null, organizationTimeZone: "UTC" });
    expect(myHistory).toHaveBeenCalledTimes(1);
    expect(myHistory).toHaveBeenCalledWith("44444444-4444-4444-8444-444444444444", { limit: 20 });
  });

  it("maps a report-section domain error to its typed tRPC code", async () => {
    const myHistory = vi.fn(() =>
      Promise.reject(
        new ReportSectionDomainError("SECTION_ALREADY_SUBMITTED", "History is unavailable."),
      ),
    );
    const caller = buildLeadCaller(myHistory);

    await expect(caller.reports.myHistory({ limit: 20 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "History is unavailable.",
    });
  });
});
