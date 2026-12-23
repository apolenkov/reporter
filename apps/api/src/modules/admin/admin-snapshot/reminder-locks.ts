import { Prisma } from "@prisma/client";

import { AdminSnapshotConflictError } from "../admin-errors.js";

export interface LockedReminderRule {
  id: string;
  reportId: string;
  kind: string;
  fireAt: Date;
  deadline: Date;
  policyId: string;
  timezone: string;
  version: number;
  _count: { executions: number };
}

interface ReminderRuleScope {
  readonly ruleIds: readonly string[];
  readonly policyIds: readonly string[];
  readonly reportIds: readonly string[];
}

interface ReminderRestoreTargets {
  readonly ruleIds: readonly string[];
  readonly targetPolicyIds: readonly string[];
  readonly reportIds?: readonly string[];
}

const LOCKED_RULE_SELECT = {
  id: true,
  reportId: true,
  kind: true,
  fireAt: true,
  deadline: true,
  policyId: true,
  timezone: true,
  version: true,
  _count: { select: { executions: true } },
} satisfies Prisma.ReminderRuleSelect;

const sortedIds = (ids: readonly string[]): string[] =>
  [...ids].sort((left, right) => left.localeCompare(right));

async function lockPolicies(
  tx: Prisma.TransactionClient,
  policyIds: readonly string[],
): Promise<void> {
  const orderedIds = sortedIds(policyIds);
  if (orderedIds.length === 0) return;
  await tx.$queryRaw(Prisma.sql`
    SELECT "id" FROM "ReminderPolicy"
    WHERE "id" IN (${Prisma.join(orderedIds)})
    ORDER BY "id" FOR UPDATE
  `);
}

function ruleLockConditions({ ruleIds, policyIds, reportIds }: ReminderRuleScope): Prisma.Sql[] {
  return [
    ...(ruleIds.length > 0 ? [Prisma.sql`"id" IN (${Prisma.join([...ruleIds])})`] : []),
    ...(policyIds.length > 0 ? [Prisma.sql`"policyId" IN (${Prisma.join([...policyIds])})`] : []),
    ...(reportIds.length > 0 ? [Prisma.sql`"reportId" IN (${Prisma.join([...reportIds])})`] : []),
  ];
}

function ruleReadFilters({
  ruleIds,
  policyIds,
  reportIds,
}: ReminderRuleScope): Prisma.ReminderRuleWhereInput[] {
  return [
    ...(ruleIds.length > 0 ? [{ id: { in: [...ruleIds] } }] : []),
    ...(policyIds.length > 0 ? [{ policyId: { in: [...policyIds] } }] : []),
    ...(reportIds.length > 0 ? [{ reportId: { in: [...reportIds] } }] : []),
  ];
}

async function lockAndReadRules(
  tx: Prisma.TransactionClient,
  scope: ReminderRuleScope,
): Promise<LockedReminderRule[]> {
  const ordered: ReminderRuleScope = {
    ruleIds: sortedIds(scope.ruleIds),
    policyIds: sortedIds(scope.policyIds),
    reportIds: sortedIds(scope.reportIds),
  };
  const lockConditions = ruleLockConditions(ordered);
  if (lockConditions.length === 0) return [];
  await tx.$queryRaw(Prisma.sql`
    SELECT "id" FROM "ReminderRule"
    WHERE ${Prisma.join(lockConditions, " OR ")}
    ORDER BY "id" FOR UPDATE
  `);
  return tx.reminderRule.findMany({
    where: { OR: ruleReadFilters(ordered) },
    select: LOCKED_RULE_SELECT,
  });
}

async function readCurrentPolicyOwners(
  tx: Prisma.TransactionClient,
  ruleIds: readonly string[],
  reportIds: readonly string[],
): Promise<{ policyId: string }[]> {
  if (ruleIds.length === 0 && reportIds.length === 0) return [];
  return tx.reminderRule.findMany({
    where: { OR: ruleReadFilters({ ruleIds, policyIds: [], reportIds }) },
    select: { policyId: true },
  });
}

function assertNoRuleLeftLockedPolicies(
  currentRules: readonly LockedReminderRule[],
  ruleIds: readonly string[],
  lockedPolicyIds: ReadonlySet<string>,
): void {
  const movedRule = currentRules.find(
    (rule) => ruleIds.includes(rule.id) && !lockedPolicyIds.has(rule.policyId),
  );
  if (movedRule) {
    throw new AdminSnapshotConflictError(
      `Reminder rule ${movedRule.id} changed policy ownership during recovery lock acquisition.`,
    );
  }
}

/** Locks target and current source policies before recovery rule mutation. */
export async function lockReminderRestoreGraph(
  tx: Prisma.TransactionClient,
  { ruleIds, targetPolicyIds, reportIds = [] }: ReminderRestoreTargets,
): Promise<LockedReminderRule[]> {
  const currentOwners = await readCurrentPolicyOwners(tx, ruleIds, reportIds);
  const policyIds = sortedIds([
    ...new Set([...targetPolicyIds, ...currentOwners.map((owner) => owner.policyId)]),
  ]);
  await lockPolicies(tx, policyIds);
  const currentRules = await lockAndReadRules(tx, { ruleIds, policyIds, reportIds });
  assertNoRuleLeftLockedPolicies(currentRules, ruleIds, new Set(policyIds));
  return currentRules;
}
