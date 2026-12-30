import type { z } from "zod";

import type { DbRole } from "../auth/auth.js";
import {
  type ReminderRecoverySnapshot,
  validateReminderRecoveryReferences,
} from "./reminder-recovery.validation.js";

type SnapshotCollectionName =
  "groups" | "periods" | "policies" | "projects" | "reminderExecutions" | "reminderRules" | "users";

interface AdminSnapshotIntegrityInput extends ReminderRecoverySnapshot {
  readonly users: readonly {
    readonly id: string;
    readonly email: string;
    readonly role: DbRole;
    readonly reportingGroupId?: string | null | undefined;
  }[];
  readonly groups: readonly {
    readonly id: string;
    readonly headUserId?: string | null | undefined;
  }[];
  readonly projects: readonly (
    | { readonly id: string; readonly leadId: string }
    | { readonly id: string; readonly leadIds: readonly string[] }
  )[];
  readonly periods: readonly (ReminderRecoverySnapshot["periods"][number] & {
    readonly publishedById: string | null;
  })[];
}

interface SnapshotUniqueKey<Row> {
  readonly collection: SnapshotCollectionName;
  readonly field: string;
  readonly label: string;
  readonly keyOf: (row: Row) => string;
}

function validateUniqueKey<Row>(
  rows: readonly Row[],
  { collection, field, label, keyOf }: SnapshotUniqueKey<Row>,
  context: z.RefinementCtx,
): void {
  const firstIndexes = new Map(rows.map((row, index) => [keyOf(row), index] as const).toReversed());
  rows.forEach((row, index) => {
    const key = keyOf(row);
    const firstIndex = firstIndexes.get(key);
    if (firstIndex !== undefined && firstIndex !== index) {
      context.addIssue({
        code: "custom",
        path: [collection, index, field],
        message: `${label} duplicates ${collection}[${firstIndex}].`,
      });
    }
  });
}

/**
 * Canonical user email identity: trimmed and case-folded. The snapshot
 * comparator, live write boundaries, and case-insensitive lookups all share
 * this one function so two persisted users can never differ only by case.
 */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

function validateIds(
  rows: readonly { readonly id: string }[],
  collection: SnapshotCollectionName,
  context: z.RefinementCtx,
): void {
  validateUniqueKey(
    rows,
    { collection, field: "id", label: "Snapshot id", keyOf: (row) => row.id },
    context,
  );
}

type SnapshotUser = AdminSnapshotIntegrityInput["users"][number];
type SnapshotGroup = AdminSnapshotIntegrityInput["groups"][number];
type SnapshotRule = AdminSnapshotIntegrityInput["reminderRules"][number];
type SnapshotExecution = AdminSnapshotIntegrityInput["reminderExecutions"][number];

const USER_EMAIL_KEY: SnapshotUniqueKey<SnapshotUser> = {
  collection: "users",
  field: "email",
  label: "User email",
  keyOf: (user) => normalizeEmail(user.email),
};

const REMINDER_RULE_KEY: SnapshotUniqueKey<SnapshotRule> = {
  collection: "reminderRules",
  field: "policyId",
  label: "Reminder report-policy-version tuple",
  keyOf: (rule) => `${rule.reportId}\u0000${rule.policyId}\u0000${rule.version}`,
};

const REMINDER_EXECUTION_KEY: SnapshotUniqueKey<SnapshotExecution> = {
  collection: "reminderExecutions",
  field: "dedupeKey",
  label: "Reminder execution dedupe key",
  keyOf: (execution) => execution.dedupeKey,
};

function validateUniqueIdentities(
  snapshot: AdminSnapshotIntegrityInput,
  context: z.RefinementCtx,
): void {
  validateIds(snapshot.users, "users", context);
  validateIds(snapshot.groups, "groups", context);
  validateIds(snapshot.projects, "projects", context);
  validateIds(snapshot.periods, "periods", context);
  validateIds(snapshot.reminderRules, "reminderRules", context);
  validateIds(snapshot.reminderExecutions, "reminderExecutions", context);
  validateIds(snapshot.policies, "policies", context);
  validateUniqueKey(snapshot.users, USER_EMAIL_KEY, context);
  validateUniqueKey(snapshot.reminderRules, REMINDER_RULE_KEY, context);
  validateUniqueKey(snapshot.reminderExecutions, REMINDER_EXECUTION_KEY, context);
}

function validateUserGroups(snapshot: AdminSnapshotIntegrityInput, context: z.RefinementCtx): void {
  const groupIds = new Set(snapshot.groups.map((group) => group.id));
  snapshot.users.forEach((user, index) => {
    if (user.role !== "viewer" && user.reportingGroupId == null) {
      context.addIssue({
        code: "custom",
        path: ["users", index, "reportingGroupId"],
        message: "Snapshot users with lead, head, or admin roles require reportingGroupId.",
      });
    }
    if (user.reportingGroupId != null && !groupIds.has(user.reportingGroupId)) {
      context.addIssue({
        code: "custom",
        path: ["users", index, "reportingGroupId"],
        message: "User reportingGroupId must reference a snapshot reporting group.",
      });
    }
  });
}

function findGroupHeadProblem(head: SnapshotUser | undefined, group: SnapshotGroup) {
  if (!head) return "Group headUserId must reference a snapshot user.";
  if (head.role !== "head" && head.role !== "admin") {
    return "Group headUserId must reference a head or admin user.";
  }
  if (head.role === "head" && head.reportingGroupId !== group.id) {
    return "Group headUserId must belong to that reporting group.";
  }
  return undefined;
}

function validateGroupHeads(
  groups: AdminSnapshotIntegrityInput["groups"],
  usersById: ReadonlyMap<string, SnapshotUser>,
  context: z.RefinementCtx,
): void {
  groups.forEach((group, index) => {
    if (group.headUserId == null) return;
    const message = findGroupHeadProblem(usersById.get(group.headUserId), group);
    if (message === undefined) return;
    context.addIssue({ code: "custom", path: ["groups", index, "headUserId"], message });
  });
}

function validateProjectLeads(
  projects: AdminSnapshotIntegrityInput["projects"],
  usersById: ReadonlyMap<string, SnapshotUser>,
  context: z.RefinementCtx,
): void {
  projects.forEach((project, index) => {
    const ids = "leadIds" in project ? project.leadIds : [project.leadId];
    const missing = ids.findIndex((id) => !usersById.has(id));
    if (missing !== -1) {
      context.addIssue({
        code: "custom",
        path:
          "leadIds" in project
            ? ["projects", index, "leadIds", missing]
            : ["projects", index, "leadId"],
        message: "Project leadId must reference a snapshot user.",
      });
    }
  });
}

function validatePeriodPublishers(
  periods: AdminSnapshotIntegrityInput["periods"],
  usersById: ReadonlyMap<string, SnapshotUser>,
  context: z.RefinementCtx,
): void {
  periods.forEach((period, index) => {
    if (period.publishedById && !usersById.has(period.publishedById)) {
      context.addIssue({
        code: "custom",
        path: ["periods", index, "publishedById"],
        message: "Published period publisher must reference a snapshot user.",
      });
    }
  });
}

function validateUserReferences(
  snapshot: AdminSnapshotIntegrityInput,
  context: z.RefinementCtx,
): void {
  const usersById = new Map(snapshot.users.map((user) => [user.id, user]));
  validateGroupHeads(snapshot.groups, usersById, context);
  validateProjectLeads(snapshot.projects, usersById, context);
  validatePeriodPublishers(snapshot.periods, usersById, context);
}

/** Validates deterministic identities and same-snapshot foreign-key closure. */
export function validateAdminSnapshotIntegrity(
  snapshot: AdminSnapshotIntegrityInput,
  context: z.RefinementCtx,
): void {
  validateUniqueIdentities(snapshot, context);
  validateUserGroups(snapshot, context);
  validateUserReferences(snapshot, context);
  validateReminderRecoveryReferences(snapshot, context);
}
