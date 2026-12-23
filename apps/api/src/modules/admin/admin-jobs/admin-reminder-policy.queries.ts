import type { Prisma, ReminderPolicy as ReminderPolicyRow } from "@prisma/client";
import { type ReminderPolicy, reminderPolicySchema } from "@weeklyreport/shared";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import {
  lockLiveReminderReports,
  lockReminderPolicy,
  reconcileLockedPolicyForReport,
} from "../../reminders/index.js";
import { audienceFromPrisma, audienceToPrisma } from "../admin-enum-mappers";
import {
  AdminReminderPolicyConflictError,
  AdminReminderPolicyNotFoundError,
  type AdminRepository,
} from "../admin-reopen-request-lifecycle/admin-shared.js";

const POLICY_SAVE_LOCK_ATTEMPTS = 3;

interface LockedPolicySave {
  readonly row: ReminderPolicyRow;
  readonly created: boolean;
}

function parsePolicyRow(row: ReminderPolicyRow): ReminderPolicy {
  return reminderPolicySchema.parse({
    id: row.id,
    kind: row.kind,
    offsetMinutes: row.offsetMinutes,
    timezone: row.timezone,
    audience: audienceFromPrisma[row.audience],
    active: row.active,
    // Surface the validity window so the
    // Reminders Tab can render and edit it.
    validFrom: row.validFrom,
    validUntil: row.validUntil,
  });
}

export async function listReminderPolicies(prisma: PrismaService): Promise<ReminderPolicy[]> {
  const rows = await prisma.reminderPolicy.findMany({
    orderBy: [{ kind: "asc" }, { offsetMinutes: "asc" }],
  });
  return rows.map(parsePolicyRow);
}

async function saveLockedPolicy(
  tx: Prisma.TransactionClient,
  policy: ReminderPolicy,
  attemptsRemaining: number,
): Promise<LockedPolicySave> {
  const { id, kind, offsetMinutes, timezone, active, validFrom, validUntil } = policy;
  const audience = audienceToPrisma[policy.audience];
  const data = { kind, offsetMinutes, timezone, audience, active, validFrom, validUntil };
  const inserted = await tx.reminderPolicy.createMany({
    data: { id, ...data },
    skipDuplicates: true,
  });
  const locked = await lockReminderPolicy(tx, id);
  // Read Committed can skip a conflicting row deleted before the lock.
  if (!locked) {
    if (attemptsRemaining > 1) return saveLockedPolicy(tx, policy, attemptsRemaining - 1);
    throw new AdminReminderPolicyConflictError(
      "Reminder policy changed concurrently. Retry saving it.",
    );
  }
  const created = inserted.count === 1;
  const row = created ? locked : await tx.reminderPolicy.update({ where: { id }, data });
  return { row, created };
}

async function rebuildLiveReportRules(
  tx: Prisma.TransactionClient,
  policy: ReminderPolicyRow,
  now: Date,
): Promise<void> {
  // Shared lock order is policy, live reports in id order, then rules.
  // Policy and every current-period rule commit together. Historical rule
  // versions stay paused so retained executions keep their exact identity.
  const reports = await lockLiveReminderReports(tx);
  // Park every prior/historical version first; reconciliation below arms
  // only the latest version of each live scheduled/editable report.
  await tx.reminderRule.updateMany({
    where: { policyId: policy.id, status: "active" },
    data: { status: "paused" },
  });
  for (const report of reports) {
    await reconcileLockedPolicyForReport(tx, policy, { report, now });
  }
}

export async function saveReminderPolicy(
  prisma: PrismaService,
  policy: ReminderPolicy,
  now: Date = new Date(),
): ReturnType<AdminRepository["saveReminderPolicy"]> {
  const parsed = reminderPolicySchema.parse(policy);
  const { row, created } = await prisma.$transaction(async (tx) => {
    const saved = await saveLockedPolicy(tx, parsed, POLICY_SAVE_LOCK_ATTEMPTS);
    await rebuildLiveReportRules(tx, saved.row, now);
    return saved;
  });
  return { policy: parsePolicyRow(row), created };
}

export async function deleteReminderPolicy(prisma: PrismaService, policyId: string): Promise<void> {
  // The mandatory FK cascades rules (and their executions) atomically with
  // the policy delete, so a concurrent applicator can never leave an orphan.
  // Only a missing row (P2025) becomes a typed NOT_FOUND; any other failure
  // propagates unchanged.
  try {
    await prisma.reminderPolicy.delete({ where: { id: policyId } });
  } catch (error: unknown) {
    const prismaError = error as { code?: string } | null;
    if (prismaError?.code === "P2025") {
      throw new AdminReminderPolicyNotFoundError(`Reminder policy ${policyId} was not found.`);
    }
    throw error;
  }
}
