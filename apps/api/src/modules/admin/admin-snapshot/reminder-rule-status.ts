import type { Prisma } from "@prisma/client";
import {
  type AdminSnapshot,
  computeReminderFireAt,
  reminderPolicyAppliesTo,
} from "@weeklyreport/shared";

function isLiveReminderReport(report: {
  readonly archived: boolean;
  readonly periodState: string;
  readonly periodStatus: string;
  readonly status: string;
}): boolean {
  return (
    !report.archived &&
    ((report.periodState === "scheduled" &&
      report.status === "draft" &&
      report.periodStatus === "open") ||
      (report.periodState === "open" &&
        ((report.status === "draft" && report.periodStatus === "open") ||
          (report.status === "published" && report.periodStatus === "reopened"))))
  );
}

interface RestoredRuleStatusRow {
  readonly id: string;
  readonly reportId: string;
  readonly policyId: string;
  readonly kind: string;
  readonly fireAt: Date;
  readonly deadline: Date;
  readonly timezone: string;
  readonly status: "active" | "paused";
  readonly version: number;
  readonly report: {
    readonly deadline: Date | null;
    readonly status: string;
    readonly periodState: string;
    readonly periodStatus: string;
    readonly archived: boolean;
  };
  readonly policy: {
    readonly kind: string;
    readonly offsetMinutes: number;
    readonly timezone: string;
    readonly active: boolean;
    readonly validFrom: Date;
    readonly validUntil: Date | null;
  };
}

type SnapshotPolicy = AdminSnapshot["policies"][number];
type SchedulePolicy = Pick<
  SnapshotPolicy,
  "kind" | "offsetMinutes" | "timezone" | "active" | "validFrom" | "validUntil"
>;

function latestRuleIsCompatible(
  rule: RestoredRuleStatusRow,
  policy: SchedulePolicy | undefined,
): boolean {
  const { report } = rule;
  if (!policy || !isLiveReminderReport(report) || report.deadline === null) {
    return false;
  }
  const expectedFireAt = computeReminderFireAt(report.deadline, policy.offsetMinutes);
  return (
    rule.kind === policy.kind &&
    rule.timezone === policy.timezone &&
    rule.deadline.getTime() === report.deadline.getTime() &&
    rule.fireAt.getTime() === expectedFireAt.getTime() &&
    reminderPolicyAppliesTo(policy, report.deadline)
  );
}

function pauseIdsForOwner(
  rules: readonly RestoredRuleStatusRow[],
  policyById: ReadonlyMap<string, SchedulePolicy>,
): readonly string[] {
  const latest = rules.at(-1);
  if (!latest) return [];
  const historicalIds = rules
    .slice(0, -1)
    .filter((rule) => rule.status === "active")
    .map((rule) => rule.id);
  const pauseLatest =
    latest.status === "active" && !latestRuleIsCompatible(latest, policyById.get(latest.policyId));
  return pauseLatest ? [...historicalIds, latest.id] : historicalIds;
}

const RESTORED_RULE_RELATIONS = {
  report: {
    select: {
      deadline: true,
      status: true,
      periodState: true,
      periodStatus: true,
      archived: true,
    },
  },
  policy: {
    select: {
      kind: true,
      offsetMinutes: true,
      timezone: true,
      active: true,
      validFrom: true,
      validUntil: true,
    },
  },
} satisfies Prisma.ReminderRuleInclude;

async function findRulesToReconcile(
  tx: Prisma.TransactionClient,
  activePolicies: AdminSnapshot["policies"],
  reportIds: readonly string[],
): Promise<readonly RestoredRuleStatusRow[]> {
  return tx.reminderRule.findMany({
    where: {
      OR: [
        ...(activePolicies.length > 0
          ? [{ policyId: { in: activePolicies.map((policy) => policy.id) } }]
          : []),
        ...(reportIds.length > 0 ? [{ reportId: { in: [...reportIds] } }] : []),
      ],
    },
    orderBy: [{ policyId: "asc" }, { reportId: "asc" }, { version: "asc" }],
    include: RESTORED_RULE_RELATIONS,
  });
}

// Snapshot policies win; a retained rule of any other policy is judged by its stored one.
function resolveSchedulePolicies(
  activePolicies: AdminSnapshot["policies"],
  rules: readonly RestoredRuleStatusRow[],
): ReadonlyMap<string, SchedulePolicy> {
  const policyById = new Map<string, SchedulePolicy>(
    activePolicies.map((policy) => [policy.id, policy]),
  );
  for (const rule of rules) {
    if (!policyById.has(rule.policyId))
      policyById.set(rule.policyId, rule.policy as SchedulePolicy);
  }
  return policyById;
}

function collectPauseIds(
  rules: readonly RestoredRuleStatusRow[],
  policyById: ReadonlyMap<string, SchedulePolicy>,
): string[] {
  const rulesByOwner = Map.groupBy(rules, (rule) => `${rule.reportId}\u0000${rule.policyId}`);
  return [...rulesByOwner.values()].flatMap((ownerRules) =>
    pauseIdsForOwner(ownerRules, policyById),
  );
}

/** Pauses retained or superseded rules that an additive restore cannot expose. */
export async function reconcileRestoredReminderRuleStatuses(
  tx: Prisma.TransactionClient,
  policies: AdminSnapshot["policies"],
  reportIds: readonly string[] = [],
): Promise<void> {
  const activePolicies = policies.filter((policy) => policy.active);
  if (activePolicies.length === 0 && reportIds.length === 0) return;

  const rules = await findRulesToReconcile(tx, activePolicies, reportIds);
  const pauseIds = collectPauseIds(rules, resolveSchedulePolicies(activePolicies, rules));

  if (pauseIds.length > 0) {
    await tx.reminderRule.updateMany({
      where: { id: { in: pauseIds }, status: "active" },
      data: { status: "paused" },
    });
  }
}
