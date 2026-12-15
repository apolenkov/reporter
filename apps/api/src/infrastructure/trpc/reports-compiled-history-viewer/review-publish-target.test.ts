import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger.js";
import { createNullAuditLogger } from "../../../test-utils/audit-logger.js";
import { createStubAppRouterDeps } from "../../../test-utils/prisma-test-helper/stub-app-router-deps.js";
import { createAppRouter } from "../trpc/trpc.router.js";

// assembledReport/dashboard must resolve the period via getCurrentEditableId,
// never session.activeReportId (JWT-baked at login, can be stale).

const STALE_ACTIVE_REPORT_ID = "11111111-1111-4111-8111-111111111111";
const DB_RESOLVED_REPORT_ID = "22222222-2222-4222-8222-222222222222";
const HEAD_USER_ID = "33333333-3333-4333-8333-333333333333";

function buildHeadCaller() {
  const getCurrentEditableId = vi.fn(() => Promise.resolve(DB_RESOLVED_REPORT_ID));
  const getAssembledPreview = vi.fn(() => Promise.resolve({ assembled: true }));
  const getSubmissionDashboard = vi.fn(() => Promise.resolve([]));

  const deps = createStubAppRouterDeps({
    weeklyReportService: { getCurrentEditableId },
    publicationService: {
      getAssembledPreview,
      getAssembledReport: () => Promise.resolve({ assembled: true }),
    },
    reviewService: { getSubmissionDashboard },
  });

  const session = {
    userId: HEAD_USER_ID,
    email: "head@test.local",
    name: "head user",
    role: "head" as const,
    // The JWT-baked active period is older than the DB-resolved current one.
    activeReportId: STALE_ACTIVE_REPORT_ID,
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

  return {
    caller,
    getCurrentEditableId,
    getAssembledPreview,
    getSubmissionDashboard,
    session,
  };
}

describe("review.* resolve the publish target from the DB, not the stale JWT", () => {
  it("review.assembledReport reads the DB-resolved period, not session.activeReportId", async () => {
    const { caller, getAssembledPreview, session } = buildHeadCaller();

    await caller.review.assembledReport();

    expect(getAssembledPreview).toHaveBeenCalledWith(DB_RESOLVED_REPORT_ID, session);
    expect(getAssembledPreview).not.toHaveBeenCalledWith(STALE_ACTIVE_REPORT_ID, expect.anything());
  });

  it("review.dashboard scopes to the DB-resolved period, not session.activeReportId", async () => {
    const { caller, getSubmissionDashboard, session } = buildHeadCaller();

    await caller.review.dashboard();

    expect(getSubmissionDashboard).toHaveBeenCalledWith(DB_RESOLVED_REPORT_ID, session);
    expect(getSubmissionDashboard).not.toHaveBeenCalledWith(
      STALE_ACTIVE_REPORT_ID,
      expect.anything(),
    );
  });
});
