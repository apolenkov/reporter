import type {
  AdminSnapshot,
  AppSettings,
  StageAssignment,
  UserSession,
} from "@weeklyreport/shared";

import { createAppRouter } from "../../../infrastructure/trpc/trpc/trpc.router.js";
import { createNullLogger } from "../../../lib/logger/logger.js";
import { createNullAuditLogger } from "../../../test-utils/audit-logger.js";
import { type AdminRepository } from "../admin-reopen-request-lifecycle/admin-shared.js";
import { SnapshotAdminService } from "../reminder-policy-audit/snapshot-admin.service.js";
import { unusedAdminRepositoryStubs } from "./admin-repository-unused-stubs.js";

export const adminSession: UserSession = {
  userId: "00000000-0000-4000-8000-0000000000ad",
  email: "admin@weeklyreport.local",
  name: "Platform Admin",
  role: "admin",
  activeReportId: "22222222-2222-4222-8222-222222222222",
  activeReportSectionId: null,
};

// Drive the live adminProcedure, not a router copy — heads get FORBIDDEN.
function buildAdminCallerImpl(service: SnapshotAdminService, session: UserSession) {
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
export function buildAdminCaller(
  ...args: Parameters<typeof buildAdminCallerImpl>
): ReturnType<typeof buildAdminCallerImpl> {
  return buildAdminCallerImpl(...args);
}

export const headSession: UserSession = {
  userId: "00000000-0000-4000-8000-000000000001",
  email: "head@weeklyreport.local",
  name: "Department Head",
  role: "head",
  activeReportId: "22222222-2222-4222-8222-222222222222",
  activeReportSectionId: null,
};

export const leadSession: UserSession = {
  userId: "33333333-3333-4333-8333-333333333333",
  email: "lead1@weeklyreport.local",
  name: "Lead 1",
  role: "lead",
  activeReportId: "22222222-2222-4222-8222-222222222222",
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
  let currentSnapshot = structuredClone(snapshot);
  let currentSettings = structuredClone(settings);
  const assignments = new Map<string, StageAssignment>();

  return {
    ...unusedAdminRepositoryStubs(),
    getSnapshot() {
      return Promise.resolve(structuredClone(currentSnapshot));
    },
    saveSnapshot(nextSnapshot) {
      currentSnapshot = structuredClone(nextSnapshot);
      return Promise.resolve(structuredClone(currentSnapshot));
    },
    getSettings() {
      return Promise.resolve(structuredClone(currentSettings));
    },
    updateSettings(data) {
      currentSettings = { ...currentSettings, ...data };
      return Promise.resolve(structuredClone(currentSettings));
    },
    saveReportingGroup(group) {
      const exists = currentSnapshot.groups.some((row) => row.id === group.id);
      const groups = exists
        ? currentSnapshot.groups.map((row) => (row.id === group.id ? structuredClone(group) : row))
        : [...currentSnapshot.groups, structuredClone(group)];
      currentSnapshot = { ...currentSnapshot, groups };
      return Promise.resolve(structuredClone(group));
    },
    archiveReportingGroup(groupId) {
      const group = currentSnapshot.groups.find((row) => row.id === groupId);
      if (!group) return Promise.reject(new Error(`ReportingGroup ${groupId} not found.`));
      const archivedGroup = { ...group, archived: true };
      currentSnapshot = {
        ...currentSnapshot,
        groups: currentSnapshot.groups.map((row) => (row.id === groupId ? archivedGroup : row)),
      };
      return Promise.resolve(structuredClone(archivedGroup));
    },
    saveStageAssignment(data) {
      const existing = [...assignments.values()].find(
        (a) => a.stageId === data.stageId && a.projectId === data.projectId,
      );
      if (existing) {
        const updated: StageAssignment = {
          ...existing,
          userId: data.userId,
        };
        assignments.set(existing.id, updated);
        return Promise.resolve(structuredClone(updated));
      }
      const assignment: StageAssignment = {
        id: crypto.randomUUID(),
        userId: data.userId,
        stageId: data.stageId,
        projectId: data.projectId,
        stageName: "Development",
        userName: "Test User",
      };
      assignments.set(assignment.id, assignment);
      return Promise.resolve(structuredClone(assignment));
    },
    deleteStageAssignment(id) {
      if (!assignments.has(id)) {
        return Promise.reject(new Error(`StageAssignment ${id} not found.`));
      }
      assignments.delete(id);
      return Promise.resolve();
    },
    listStageAssignments(projectId) {
      return Promise.resolve(
        [...assignments.values()]
          .filter((a) => a.projectId === projectId)
          .map((a) => structuredClone(a)),
      );
    },
    // Targeted single-entity writes — each touches only the named row, mirroring
    // the prisma repository. Users/projects stay name-sorted so the read shape
    // matches getSnapshot's `orderBy name asc`.
    upsertUser(user) {
      const exists = currentSnapshot.users.some((row) => row.id === user.id);
      const nextUsers = exists
        ? currentSnapshot.users.map((row) => (row.id === user.id ? structuredClone(user) : row))
        : [...currentSnapshot.users, structuredClone(user)];
      currentSnapshot = {
        ...currentSnapshot,
        users: [...nextUsers].sort((left, right) => left.name.localeCompare(right.name, "ru")),
      };
      return Promise.resolve();
    },
    removeUser(userId) {
      currentSnapshot = {
        ...currentSnapshot,
        users: currentSnapshot.users.filter((row) => row.id !== userId),
      };
      return Promise.resolve();
    },
    upsertProject(project) {
      const exists = currentSnapshot.projects.some((row) => row.id === project.id);
      const nextProjects = exists
        ? currentSnapshot.projects.map((row) =>
            row.id === project.id ? structuredClone(project) : row,
          )
        : [...currentSnapshot.projects, structuredClone(project)];
      currentSnapshot = {
        ...currentSnapshot,
        projects: [...nextProjects].sort((left, right) =>
          left.name.localeCompare(right.name, "ru"),
        ),
      };
      return Promise.resolve();
    },
    removeProject(projectId) {
      currentSnapshot = {
        ...currentSnapshot,
        projects: currentSnapshot.projects.map((row) =>
          row.id === projectId ? { ...row, archived: true } : row,
        ),
      };
      return Promise.resolve();
    },
  };
}
