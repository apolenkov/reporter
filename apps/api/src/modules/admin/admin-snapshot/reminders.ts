import type { Prisma } from "@prisma/client";
import type { AdminSnapshot } from "@weeklyreport/shared";

import type { PolicyApplicatorService } from "../../reminders/index.js";
import { audienceToPrisma } from "../admin-enum-mappers.js";
import { AdminSnapshotConflictError } from "../admin-errors.js";

interface CurrentReminderRule {
  readonly id: string;
  readonly reportId: string;
  readonly kind: string;
  readonly fireAt: Date;
  readonly deadline: Date;
  readonly policyId: string;
  readonly timezone: string;
  readonly version: number;
  readonly _count: { readonly executions: number };
}

export interface NewlyCreatedPeriod {
  id: string;
  deadline: Date;
}

export async function upsertReminderPolicies(
  tx: Prisma.TransactionClient,
  policies: AdminSnapshot["policies"],
): Promise<void> {
  for (const policy of policies) {
    const data = {
      kind: policy.kind,
      offsetMinutes: policy.offsetMinutes,
      timezone: policy.timezone,
      audience: audienceToPrisma[policy.audience],
      active: policy.active,
      validFrom: policy.validFrom,
      validUntil: policy.validUntil,
    };
    await tx.reminderPolicy.upsert({
      where: { id: policy.id },
      create: { id: policy.id, ...data },
      update: data,
    });
    if (!policy.active) {
      // Restore is additive, so rules omitted from the snapshot remain live.
      // A disabled restored policy must make every retained version ineligible.
      await tx.reminderRule.updateMany({
        where: { policyId: policy.id },
        data: { status: "paused" },
      });
    }
  }
}

type SnapshotRule = AdminSnapshot["reminderRules"][number];

function changesDeliveryIdentity(current: CurrentReminderRule, rule: SnapshotRule): boolean {
  return (
    current.reportId !== rule.reportId ||
    current.policyId !== rule.policyId ||
    current.kind !== rule.kind ||
    current.fireAt.getTime() !== rule.fireAt.getTime() ||
    current.deadline.getTime() !== rule.deadline.getTime() ||
    current.timezone !== rule.timezone ||
    current.version !== rule.version
  );
}

function assertRetainedDeliveryIdentity(
  current: CurrentReminderRule | undefined,
  rule: SnapshotRule,
): void {
  if (current && current._count.executions > 0 && changesDeliveryIdentity(current, rule)) {
    throw new AdminSnapshotConflictError(
      `Reminder rule ${rule.id} cannot change delivery identity while executions are retained.`,
    );
  }
}

export async function upsertReminderRules(
  tx: Prisma.TransactionClient,
  reminderRules: AdminSnapshot["reminderRules"],
  currentRules: readonly CurrentReminderRule[],
): Promise<void> {
  const currentRulesById = new Map(currentRules.map((rule) => [rule.id, rule]));
  for (const rule of reminderRules) {
    const currentRule = currentRulesById.get(rule.id);
    assertRetainedDeliveryIdentity(currentRule, rule);
    const data = {
      policyId: rule.policyId,
      kind: rule.kind,
      fireAt: rule.fireAt,
      deadline: rule.deadline,
      timezone: rule.timezone,
      status: rule.status,
      version: rule.version,
      reportId: rule.reportId,
    };
    await (currentRule
      ? tx.reminderRule.update({ where: { id: rule.id }, data })
      : tx.reminderRule.create({ data: { id: rule.id, ...data } }));
  }
}

const restoredPolicyIdsByReport = (
  reminderRules: AdminSnapshot["reminderRules"],
): ReadonlyMap<string, ReadonlySet<string>> =>
  new Map(
    [...Map.groupBy(reminderRules, (rule) => rule.reportId)].map(([reportId, rules]) => [
      reportId,
      new Set(rules.map((rule) => rule.policyId)),
    ]),
  );

export interface PostCommitPolicyFailure {
  readonly periodId: string;
  readonly error: string;
}

const rawErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

// Runs after the restore transaction commits: one period's applicator failure
// must not skip the rest or fail the already-committed restore. Failures are
// returned so the caller can log them; the hourly missing-rule repair sweep
// converges them later.
export async function applyPoliciesToNewPeriods(
  policyApplicator: PolicyApplicatorService | undefined,
  reminderRules: AdminSnapshot["reminderRules"],
  periods: readonly NewlyCreatedPeriod[],
): Promise<PostCommitPolicyFailure[]> {
  const failures: PostCommitPolicyFailure[] = [];
  if (policyApplicator === undefined) return failures;
  const policyIdsByReport = restoredPolicyIdsByReport(reminderRules);
  const now = new Date();
  for (const period of periods) {
    try {
      await policyApplicator.applyToPeriod(period.id, now, policyIdsByReport.get(period.id));
    } catch (error: unknown) {
      failures.push({ periodId: period.id, error: rawErrorMessage(error) });
    }
  }
  return failures;
}
