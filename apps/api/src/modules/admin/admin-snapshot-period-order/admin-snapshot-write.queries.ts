import type { Prisma } from "@prisma/client";
import { type AdminSnapshot, adminSnapshotRestoreSchema } from "@weeklyreport/shared";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { type AppLogger, createNullLogger } from "../../../lib/logger/logger.js";
import { isUniqueViolation } from "../../../lib/logger/prisma-unique-violation.js";
import { reconcileRestoredProjectAssignment } from "../../../lib/logger/project-assignment.js";
import { lockStatusGraph } from "../../../lib/saml-env-keys/status-graph-lock.js";
import { lockAndAssertGroupHead } from "../../../lib/saml-env-keys/user-activity-assignment.js";
import type { PolicyApplicatorService } from "../../reminders/index.js";
import { replaceRestoredPublishedProjections } from "../../search/index.js";
import { writePeriodRow } from "../admin-entity-write.queries";
import { AdminSnapshotConflictError } from "../admin-errors.js";
import { lockAndValidateSnapshotAssignmentGraph } from "../admin-snapshot/assignment-graph.js";
import { lockRestoredReports } from "../admin-snapshot/period-locks.js";
import { upsertReminderExecutions } from "../admin-snapshot/reminder-execution-restore.js";
import {
  type LockedReminderRule,
  lockReminderRestoreGraph,
} from "../admin-snapshot/reminder-locks.js";
import { reconcileRestoredReminderRuleStatuses } from "../admin-snapshot/reminder-rule-status.js";
import {
  applyPoliciesToNewPeriods,
  type NewlyCreatedPeriod,
  type PostCommitPolicyFailure,
  upsertReminderPolicies,
  upsertReminderRules,
} from "../admin-snapshot/reminders.js";
import { upsertUsers } from "../admin-snapshot/users.js";
import { getSnapshot } from "./admin-snapshot.queries";

async function upsertGroups(
  tx: Prisma.TransactionClient,
  groups: AdminSnapshot["groups"],
): Promise<void> {
  const currentGroupIds = new Set((await tx.reportingGroup.findMany()).map((g) => g.id));
  for (const group of groups) {
    if (currentGroupIds.has(group.id)) {
      await tx.reportingGroup.update({
        where: { id: group.id },
        data: {
          name: group.name,
          description: group.description ?? null,
          archived: group.archived,
        },
      });
    } else {
      await tx.reportingGroup.create({
        data: {
          id: group.id,
          name: group.name,
          description: group.description ?? null,
          archived: group.archived,
        },
      });
    }
  }
}

async function applyGroupHeads(
  tx: Prisma.TransactionClient,
  groups: AdminSnapshot["groups"],
): Promise<void> {
  // After upsertUsers: groups precede users, so headUserId was omitted earlier
  // (FK would fail on create while the head User row did not exist yet).
  for (const group of [...groups].sort((left, right) => left.id.localeCompare(right.id))) {
    await lockAndAssertGroupHead(tx, group.headUserId, group.id);
    await tx.reportingGroup.update({
      where: { id: group.id },
      data: { headUserId: group.headUserId ?? null },
    });
  }
}

async function upsertRestoredProjects(
  tx: Prisma.TransactionClient,
  projects: AdminSnapshot["projects"],
  previousLeadsByProject: ReadonlyMap<string, readonly string[]>,
): Promise<void> {
  for (const project of projects) {
    await reconcileRestoredProjectAssignment(
      tx,
      project,
      previousLeadsByProject.get(project.id) ?? [],
    );
  }
}

async function upsertPeriods(
  tx: Prisma.TransactionClient,
  periods: AdminSnapshot["periods"],
): Promise<{ newlyCreatedPeriods: NewlyCreatedPeriod[] }> {
  // New periods only (post-commit applicator); deadline-less excluded because
  // reminder offsets are deadline-relative. The reduce threads a promise so the
  // row writes stay sequential inside the transaction.
  const newlyCreatedPeriods = await periods.reduce<Promise<NewlyCreatedPeriod[]>>(
    async (pending, period) => {
      const accumulated = await pending;
      const { created } = await writePeriodRow(tx, period);
      return created && period.deadline !== null
        ? [...accumulated, { id: period.id, deadline: period.deadline }]
        : accumulated;
    },
    Promise.resolve([]),
  );
  return { newlyCreatedPeriods };
}

async function lockRestoreTargets(tx: Prisma.TransactionClient, snapshot: AdminSnapshot) {
  await lockStatusGraph(tx);
  const reportIds = snapshot.periods.map((period) => period.id);
  const currentRules = await lockReminderRestoreGraph(tx, {
    ruleIds: snapshot.reminderRules.map((rule) => rule.id),
    targetPolicyIds: snapshot.policies.map((policy) => policy.id),
    reportIds,
  });
  await lockRestoredReports(tx, reportIds);
  const previousLeadsByProject = await lockAndValidateSnapshotAssignmentGraph(tx, snapshot);
  return { currentRules, previousLeadsByProject };
}

async function restorePeople(tx: Prisma.TransactionClient, snapshot: AdminSnapshot): Promise<void> {
  // Groups precede users because User.reportingGroupId is a foreign key.
  await upsertGroups(tx, snapshot.groups);
  await upsertUsers(tx, snapshot.users);
  // Apply group head assignments now that every head's User row exists;
  // upsertGroups only wrote name/description/archived.
  await applyGroupHeads(tx, snapshot.groups);
}

async function restoreReminders(
  tx: Prisma.TransactionClient,
  snapshot: AdminSnapshot,
  currentRules: readonly LockedReminderRule[],
): Promise<void> {
  await upsertReminderPolicies(tx, snapshot.policies);
  await upsertReminderRules(tx, snapshot.reminderRules, currentRules);
  await reconcileRestoredReminderRuleStatuses(
    tx,
    snapshot.policies,
    snapshot.periods.map((period) => period.id),
  );
  // Executions depend on rules and carry the dedupe/payload lifecycle that
  // prevents recovery from rescheduling or losing a delivery.
  await upsertReminderExecutions(tx, snapshot.reminderExecutions);
}

async function restoreSnapshot(tx: Prisma.TransactionClient, snapshot: AdminSnapshot) {
  const { currentRules, previousLeadsByProject } = await lockRestoreTargets(tx, snapshot);
  await restorePeople(tx, snapshot);
  const periods = await upsertPeriods(tx, snapshot.periods);
  await upsertRestoredProjects(tx, snapshot.projects, previousLeadsByProject);
  await replaceRestoredPublishedProjections(
    tx,
    snapshot.periods.map((period) => ({
      reportId: period.id,
      snapshot: period.publishedSnapshot,
    })),
  );
  await restoreReminders(tx, snapshot, currentRules);
  return periods;
}

// A live row (e.g. a concurrent targeted save) already holds a unique
// identity the snapshot writes. The restore has rolled back, so this is a
// live-data conflict, not a crash; keep the constraint detail in the log.
function rethrowRestoreFailure(error: unknown, logger: AppLogger): never {
  if (isUniqueViolation(error)) {
    logger.warn("snapshot restore hit a unique constraint", {
      phase: "snapshot-restore",
      error: error instanceof Error ? error.message : String(error),
    });
    throw new AdminSnapshotConflictError(
      "Snapshot restore conflicts with an existing record (id, email or SAML identity). Resolve the conflicting record and retry.",
    );
  }
  throw error;
}

function logPolicyFailures(failures: readonly PostCommitPolicyFailure[], logger: AppLogger): void {
  if (failures.length === 0) return;
  // The restore transaction already committed; the hourly
  // RemindersPolicyRepairScheduler fills in the missing rules next sweep.
  logger.error("post-commit reminder policy application failed", {
    phase: "snapshot-restore",
    committed: true,
    reportIds: failures.map((failure) => failure.periodId),
    errors: failures.map((failure) => failure.error),
  });
}

interface SnapshotRestoreServices {
  readonly policyApplicator?: PolicyApplicatorService | undefined;
  readonly logger?: AppLogger;
}

// Additive admin-recovery restore for the contract's listed entities; this is
// not a PostgreSQL DR backup. Removals use remove* primitives. Policy
// applicator runs post-commit on newly created periods.
// Spec: openspec/specs/admin-snapshot-restore
export async function saveSnapshot(
  prisma: PrismaService,
  snapshot: AdminSnapshot,
  { policyApplicator, logger = createNullLogger() }: SnapshotRestoreServices = {},
): Promise<AdminSnapshot> {
  // Repository callers can bypass the public service, so validate here before
  // opening a transaction. Non-viewer users must carry their explicit group;
  // restore never selects or creates a substitute group.
  const parsedSnapshot = adminSnapshotRestoreSchema.parse(snapshot);
  const { newlyCreatedPeriods } = await prisma
    .$transaction((tx) => restoreSnapshot(tx, parsedSnapshot))
    .catch((error: unknown) => rethrowRestoreFailure(error, logger));

  // Post-commit so applicator failure cannot roll back periods. Skip pairs the
  // snapshot already wrote (would clobber restored status) and pass `now` so
  // already-elapsed instants from an old snapshot are not re-dispatched.
  const policyFailures = await applyPoliciesToNewPeriods(
    policyApplicator,
    parsedSnapshot.reminderRules,
    newlyCreatedPeriods,
  );
  logPolicyFailures(policyFailures, logger);

  return getSnapshot(prisma);
}
