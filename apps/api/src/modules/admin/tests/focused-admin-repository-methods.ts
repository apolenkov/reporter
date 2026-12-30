import type {
  AdminProject,
  AdminProjectSaveInput,
  AdminSnapshot,
  AppSettings,
  StageAssignment,
} from "@weeklyreport/shared";

import { AdminRecordChangedError } from "../admin-errors.js";
import { type AdminRepository } from "../admin-reopen-request-lifecycle/admin-shared.js";

export interface RepositoryState {
  readonly snapshot: () => AdminSnapshot;
  readonly replaceSnapshot: (next: AdminSnapshot) => void;
  readonly settings: () => AppSettings;
  readonly replaceSettings: (next: AppSettings) => void;
  readonly assignments: Map<string, StageAssignment>;
}

export function createRepositoryState(
  snapshot: AdminSnapshot,
  settings: AppSettings,
): RepositoryState {
  let currentSnapshot = structuredClone(snapshot);
  let currentSettings = structuredClone(settings);
  return {
    snapshot: () => currentSnapshot,
    replaceSnapshot: (next) => {
      currentSnapshot = next;
    },
    settings: () => currentSettings,
    replaceSettings: (next) => {
      currentSettings = next;
    },
    assignments: new Map(),
  };
}

export function snapshotMethods(
  state: RepositoryState,
): Pick<AdminRepository, "getSnapshot" | "saveSnapshot" | "getSettings" | "updateSettings"> {
  return {
    getSnapshot() {
      return Promise.resolve(structuredClone(state.snapshot()));
    },
    saveSnapshot(nextSnapshot) {
      state.replaceSnapshot(structuredClone(nextSnapshot));
      return Promise.resolve(structuredClone(state.snapshot()));
    },
    getSettings() {
      return Promise.resolve(structuredClone(state.settings()));
    },
    updateSettings(data) {
      state.replaceSettings({ ...state.settings(), ...data });
      return Promise.resolve(structuredClone(state.settings()));
    },
  };
}

export function reportingGroupMethods(
  state: RepositoryState,
): Pick<AdminRepository, "saveReportingGroup" | "archiveReportingGroup"> {
  return {
    saveReportingGroup(group) {
      const exists = state.snapshot().groups.some((row) => row.id === group.id);
      const groups = exists
        ? state.snapshot().groups.map((row) => (row.id === group.id ? structuredClone(group) : row))
        : [...state.snapshot().groups, structuredClone(group)];
      state.replaceSnapshot({ ...state.snapshot(), groups });
      return Promise.resolve(structuredClone(group));
    },
    archiveReportingGroup(groupId) {
      const group = state.snapshot().groups.find((row) => row.id === groupId);
      if (!group) return Promise.reject(new Error(`ReportingGroup ${groupId} not found.`));
      const archivedGroup = { ...group, archived: true };
      state.replaceSnapshot({
        ...state.snapshot(),
        groups: state.snapshot().groups.map((row) => (row.id === groupId ? archivedGroup : row)),
      });
      return Promise.resolve(structuredClone(archivedGroup));
    },
  };
}

function saveAssignment(
  assignments: RepositoryState["assignments"],
  data: Parameters<AdminRepository["saveStageAssignment"]>[0],
): StageAssignment {
  const existing = [...assignments.values()].find(
    (a) => a.stageId === data.stageId && a.projectId === data.projectId,
  );
  if (existing) {
    const updated: StageAssignment = {
      ...existing,
      userId: data.userId,
    };
    assignments.set(existing.id, updated);
    return structuredClone(updated);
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
  return structuredClone(assignment);
}

export function stageAssignmentMethods({
  assignments,
}: RepositoryState): Pick<
  AdminRepository,
  "saveStageAssignment" | "deleteStageAssignment" | "listStageAssignments"
> {
  return {
    saveStageAssignment(data) {
      return Promise.resolve(saveAssignment(assignments, data));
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
  };
}

// Targeted single-entity writes — each touches only the named row, mirroring
// the prisma repository. Users/projects stay name-sorted so the read shape
// matches getSnapshot's `orderBy name asc`.
export function userMethods(
  state: RepositoryState,
): Pick<AdminRepository, "upsertUser" | "removeUser"> {
  return {
    upsertUser(user) {
      const exists = state.snapshot().users.some((row) => row.id === user.id);
      const nextUsers = exists
        ? state.snapshot().users.map((row) => (row.id === user.id ? structuredClone(user) : row))
        : [...state.snapshot().users, structuredClone(user)];
      state.replaceSnapshot({
        ...state.snapshot(),
        users: [...nextUsers].sort((left, right) => left.name.localeCompare(right.name, "ru")),
      });
      return Promise.resolve();
    },
    removeUser(userId) {
      state.replaceSnapshot({
        ...state.snapshot(),
        users: state.snapshot().users.filter((row) => row.id !== userId),
      });
      return Promise.resolve();
    },
  };
}

function savedProject(project: AdminProjectSaveInput, previous?: AdminProject): AdminProject {
  const { id, name, archived } = project;
  if (!project.keepLeads)
    return { id, name, archived, leadId: project.leadId, leadName: project.leadName };
  if (previous?.updatedAt?.getTime() !== project.expectedUpdatedAt.getTime())
    throw new AdminRecordChangedError();
  return { ...previous, name, archived };
}

export function projectMethods(
  state: RepositoryState,
): Pick<AdminRepository, "upsertProject" | "removeProject"> {
  return {
    upsertProject(project) {
      const projects = state.snapshot().projects;
      const previous = projects.find((row) => row.id === project.id);
      const saved = savedProject(project, previous);
      const nextProjects = [...projects.filter((row) => row.id !== project.id), saved];
      state.replaceSnapshot({
        ...state.snapshot(),
        projects: nextProjects.toSorted((left, right) => left.name.localeCompare(right.name, "ru")),
      });
      return Promise.resolve();
    },
    removeProject(projectId) {
      state.replaceSnapshot({
        ...state.snapshot(),
        projects: state
          .snapshot()
          .projects.map((row) => (row.id === projectId ? { ...row, archived: true } : row)),
      });
      return Promise.resolve();
    },
  };
}
