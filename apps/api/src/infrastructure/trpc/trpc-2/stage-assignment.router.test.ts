import type { UserSession } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger.js";
import type { ProjectAdminService } from "../../../modules/admin/index.js";
import { createNullAuditLogger } from "../../../test-utils/audit-logger.js";
import { createAdminCatalogProcedures } from "../routers/admin/catalog.procedures.js";
import { router } from "../trpc/trpc.middleware.js";

// The input schemas drop unknown keys, so a seen assignee that is not declared
// would vanish silently and the second administrator would overwrite the first.

const ADMIN: UserSession = {
  userId: "10000000-0000-4000-8000-000000000021",
  email: "fixture-admin@example.invalid",
  name: "Fixture Admin",
  role: "admin",
  activeReportId: null,
  activeReportSectionId: null,
  reportingGroupId: "10000000-0000-4000-8000-000000000022",
  reportingGroupName: "Fixture group",
};

const SAVE = {
  userId: "10000000-0000-4000-8000-000000000001",
  stageId: "10000000-0000-4000-8000-000000000002",
  projectId: "10000000-0000-4000-8000-000000000003",
};
const ID = "10000000-0000-4000-8000-000000000004";
const SEEN = "10000000-0000-4000-8000-000000000005";

function buildCaller() {
  const saveStageAssignment = vi.fn().mockResolvedValue({});
  const deleteStageAssignment = vi.fn().mockResolvedValue({ success: true });
  const projectAdminService = {
    saveStageAssignment,
    deleteStageAssignment,
  } as unknown as ProjectAdminService;
  const caller = router(createAdminCatalogProcedures({ projectAdminService })).createCaller({
    session: ADMIN,
    logger: createNullLogger(),
    auditLogger: createNullAuditLogger(),
    ip: "test-ip",
    isPdfExport: false,
    pdfReportId: null,
  });
  return { caller, saveStageAssignment, deleteStageAssignment };
}

describe("admin stage assignment routes — the assignee the caller saw", () => {
  it.each([SEEN, null])("forwards %s with a save", async (expectedUserId) => {
    const { caller, saveStageAssignment } = buildCaller();

    await caller.saveStageAssignment({ ...SAVE, expectedUserId });

    expect(saveStageAssignment).toHaveBeenCalledWith({ ...SAVE, expectedUserId });
  });

  it("forwards it with a removal", async () => {
    const { caller, deleteStageAssignment } = buildCaller();

    await caller.deleteStageAssignment({ id: ID, expectedUserId: SEEN });

    expect(deleteStageAssignment).toHaveBeenCalledWith(ID, SEEN);
  });
});
