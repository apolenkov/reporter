import { vi } from "vitest";

import type { AdminRepository } from "../admin-reopen-request-lifecycle/admin-shared.js";

type PeriodStubbedMethod =
  | "archivePeriod"
  | "createPeriodManual"
  | "deleteReport"
  | "findOverlappingPeriod"
  | "listPeriodsByState"
  | "readPeriodById"
  | "unarchivePeriod"
  | "updatePeriodManual";

type StubbedMethod =
  | PeriodStubbedMethod
  | "activateUser"
  | "attachProductToGroup"
  | "countPendingReopenRequests"
  | "deactivateUser"
  | "decideReopenRequest"
  | "deleteReminderPolicy"
  | "detachProductFromGroup"
  | "listGroupProducts"
  | "listProductGroupOwnership"
  | "listProductGroups"
  | "listReminderPolicies"
  | "listReopenRequests"
  | "listStageAssignmentCounts"
  | "listStages"
  | "saveReminderPolicy";

export type AdminRepositoryUnusedStubs = Pick<AdminRepository, StubbedMethod>;

const STUB_ID = "00000000-0000-4000-8000-000000000000";
const STUB_DATE = new Date(0);

function unusedPeriodStubs(): Pick<AdminRepository, PeriodStubbedMethod> {
  return {
    archivePeriod: vi.fn().mockResolvedValue(undefined),
    createPeriodManual: vi.fn((input) => Promise.resolve({ id: STUB_ID, ...input })),
    deleteReport: vi.fn().mockResolvedValue(undefined),
    findOverlappingPeriod: vi.fn().mockResolvedValue(null),
    listPeriodsByState: vi.fn().mockResolvedValue([]),
    readPeriodById: vi.fn().mockResolvedValue(null),
    unarchivePeriod: vi.fn().mockResolvedValue({ nextPeriodState: "open" }),
    updatePeriodManual: vi.fn().mockResolvedValue({
      id: STUB_ID,
      periodStart: STUB_DATE,
      periodEnd: STUB_DATE,
      deadline: STUB_DATE,
      weekLabel: null,
      periodState: "open",
    }),
  };
}

export function unusedAdminRepositoryStubs(): AdminRepositoryUnusedStubs {
  return {
    ...unusedPeriodStubs(),
    activateUser: vi.fn().mockResolvedValue(undefined),
    attachProductToGroup: vi.fn((input) =>
      Promise.resolve({ id: STUB_ID, ...input, createdAt: STUB_DATE }),
    ),
    countPendingReopenRequests: vi.fn().mockResolvedValue(0),
    deactivateUser: vi.fn().mockResolvedValue(undefined),
    decideReopenRequest: vi.fn().mockResolvedValue({ kind: "already-processed" }),
    deleteReminderPolicy: vi.fn().mockResolvedValue(undefined),
    detachProductFromGroup: vi.fn().mockResolvedValue(undefined),
    listGroupProducts: vi.fn().mockResolvedValue([]),
    listProductGroupOwnership: vi.fn((productIds: readonly string[]) =>
      Promise.resolve(productIds.map((productId) => ({ productId, group: null }))),
    ),
    listProductGroups: vi.fn().mockResolvedValue([]),
    listReminderPolicies: vi.fn().mockResolvedValue([]),
    listReopenRequests: vi.fn().mockResolvedValue([]),
    listStageAssignmentCounts: vi.fn().mockResolvedValue([]),
    listStages: vi.fn().mockResolvedValue([]),
    saveReminderPolicy: vi.fn<AdminRepository["saveReminderPolicy"]>((policy) =>
      Promise.resolve({ policy, created: true }),
    ),
  };
}
