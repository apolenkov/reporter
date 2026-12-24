import type { AdminSnapshot, AppSettings, UserSession } from "@weeklyreport/shared";

import { type AppRouter, createAppRouter } from "../../../infrastructure/trpc/trpc/trpc.router.js";
import { createNullLogger } from "../../../lib/logger/logger.js";
import { createNullAuditLogger } from "../../../test-utils/audit-logger.js";
import { type AdminRepository } from "../admin-reopen-request-lifecycle/admin-shared.js";
import type { SnapshotAdminService } from "../reminder-policy-audit/snapshot-admin.service.js";
import { unusedAdminRepositoryStubs } from "./admin-repository-unused-stubs.js";
import {
  createRepositoryState,
  projectMethods,
  reportingGroupMethods,
  snapshotMethods,
  stageAssignmentMethods,
  userMethods,
} from "./focused-admin-repository-methods.js";

const ACTIVE_REPORT_ID = "22222222-2222-4222-8222-222222222222";

export const adminSession: UserSession = {
  userId: "00000000-0000-4000-8000-0000000000ad",
  email: "admin@weeklyreport.local",
  name: "Platform Admin",
  role: "admin",
  activeReportId: ACTIVE_REPORT_ID,
  activeReportSectionId: null,
};

type AdminCaller = ReturnType<AppRouter["createCaller"]>;

// Drive the live adminProcedure, not a router copy — heads get FORBIDDEN.
export function buildAdminCaller(service: SnapshotAdminService, session: UserSession): AdminCaller {
  const deps = { snapshotAdminService: service } as unknown as Parameters<
    typeof createAppRouter
  >[0];

  return createAppRouter(deps).createCaller({
    session,
    logger: createNullLogger(),
    auditLogger: createNullAuditLogger(),
    ip: "test-ip",
    isPdfExport: false,
    pdfReportId: null,
  });
}

export const headSession: UserSession = {
  userId: "00000000-0000-4000-8000-000000000001",
  email: "head@weeklyreport.local",
  name: "Department Head",
  role: "head",
  activeReportId: ACTIVE_REPORT_ID,
  activeReportSectionId: null,
};

export const leadSession: UserSession = {
  userId: "33333333-3333-4333-8333-333333333333",
  email: "lead1@weeklyreport.local",
  name: "Lead 1",
  role: "lead",
  activeReportId: ACTIVE_REPORT_ID,
  activeReportSectionId: "11111111-1111-4111-8111-111111111111",
};

export const GROUP_ID = "99999999-9999-4999-8999-999999999991";
export const defaultGroup = {
  id: GROUP_ID,
  name: "Software Development",
  description: null,
  archived: false,
};

export const initialSnapshot: AdminSnapshot = {
  users: [
    {
      id: headSession.userId,
      email: headSession.email,
      name: headSession.name,
      lastName: "Department",
      firstName: "Head",
      middleName: null,
      position: null,
      role: "head",
      reportingGroupId: GROUP_ID,
      reportingGroupName: defaultGroup.name,
      isActive: true,
    },
  ],
  groups: [defaultGroup],
  projects: [],
  periods: [],
  reminderRules: [],
  reminderExecutions: [],
  policies: [],
};

// Period-cycle knobs (deadlineTime, allowReopenAfterPublish,
// reopenWindowHours) mirror the SQL defaults.
export const defaultSettings: AppSettings = {
  autoCreatePeriods: false,
  defaultDeadlineDays: 5,
  periodLengthDays: 7,
  workingDays: "mon-fri",
  gracePeriodHours: 24,
  defaultTimezone: "Europe/Moscow",
  defaultReminderAudience: "lead-with-draft",
  notificationFromEmail: null,
  notifyLeadOnReturnedSection: false,
  allowLateSubmissions: true,
  autoPublishAfterDeadline: false,
  autoArchiveWeeksAfterPublish: 0,
  deadlineTime: "18:00",
  allowReopenAfterPublish: true,
  reopenWindowHours: 72,
  unifiedActivityView: false,
};

export function createRepository(
  snapshot: AdminSnapshot,
  settings: AppSettings = defaultSettings,
): AdminRepository {
  const state = createRepositoryState(snapshot, settings);

  return {
    ...unusedAdminRepositoryStubs(),
    ...snapshotMethods(state),
    ...reportingGroupMethods(state),
    ...stageAssignmentMethods(state),
    ...userMethods(state),
    ...projectMethods(state),
  };
}
