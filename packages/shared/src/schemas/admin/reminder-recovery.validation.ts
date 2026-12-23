import type { z } from "zod";

import {
  computeReminderFireAt,
  reminderPolicyAppliesTo,
} from "../../admin/reminder-policy-time.js";
import type { ReportStatus } from "../primitives/report-primitives.schema.js";
import type { PeriodState, PeriodStatus } from "../report/report/report.schema.js";
import {
  addFailedChecks,
  addIssue,
  type FieldCheck,
  type RecoveryExecution,
  type RecoveryRule,
  validateExecution,
} from "./report-admin/reminder-execution-recovery.validation.js";

/** Recovery graph required for rule and execution cross-reference validation. */
export interface ReminderRecoverySnapshot {
  readonly periods: readonly RecoveryReport[];
  readonly policies: readonly RecoveryPolicy[];
  readonly reminderRules: readonly RecoveryRule[];
  readonly reminderExecutions: readonly RecoveryExecution[];
}

interface RecoveryReport {
  readonly id: string;
  readonly deadline: Date | null;
  readonly status: ReportStatus;
  readonly periodState: PeriodState;
  readonly periodStatus: PeriodStatus;
  readonly archived: boolean;
}

interface RecoveryPolicy {
  readonly id: string;
  readonly active: boolean;
  readonly kind: "deadline" | "escalation";
  readonly offsetMinutes: number;
  readonly timezone: string;
  readonly validFrom: Date;
  readonly validUntil: Date | null;
}

interface IndexedRule {
  readonly index: number;
  readonly rule: RecoveryRule;
}

interface RuleOwners {
  readonly report: RecoveryReport;
  readonly policy: RecoveryPolicy;
}

interface RuleOwnersById {
  readonly reportsById: ReadonlyMap<string, RecoveryReport>;
  readonly policiesById: ReadonlyMap<string, RecoveryPolicy>;
}

function validateRuleOwners(
  entry: IndexedRule,
  { reportsById, policiesById }: RuleOwnersById,
  context: z.RefinementCtx,
): void {
  if (!reportsById.has(entry.rule.reportId)) {
    addIssue(
      context,
      ["reminderRules", entry.index, "reportId"],
      "Reminder rule reportId must reference a snapshot period.",
    );
  }
  if (!policiesById.has(entry.rule.policyId)) {
    addIssue(
      context,
      ["reminderRules", entry.index, "policyId"],
      "Reminder rule policyId must reference a snapshot policy.",
    );
  }
}

function isLiveReport(report: RecoveryReport): boolean {
  return !report.archived && (report.periodState === "scheduled" || report.periodState === "open");
}

function requirePausedRule({ index, rule }: IndexedRule, context: z.RefinementCtx): void {
  if (rule.status === "paused") return;
  addIssue(
    context,
    ["reminderRules", index, "status"],
    "Rules for closed, archived, or deadline-less reports must be paused.",
  );
}

function policyMatchChecks(rule: RecoveryRule, policy: RecoveryPolicy): readonly FieldCheck[] {
  return [
    [
      "kind",
      rule.kind !== policy.kind,
      "The latest live reminder rule kind must match its policy.",
    ],
    [
      "timezone",
      rule.timezone !== policy.timezone,
      "The latest live reminder rule timezone must match its policy.",
    ],
  ];
}

function scheduleMatchChecks(
  rule: RecoveryRule,
  deadline: Date,
  policy: RecoveryPolicy,
): readonly FieldCheck[] {
  const expectedFireAt = computeReminderFireAt(deadline, policy.offsetMinutes);
  // A null date is already rejected on its own field; comparing it here would
  // add a second, misleading "must match" issue for the same path.
  return [
    [
      "deadline",
      rule.deadline !== null && rule.deadline.getTime() !== deadline.getTime(),
      "The latest live reminder rule deadline must match its report.",
    ],
    [
      "fireAt",
      rule.fireAt !== null && rule.fireAt.getTime() !== expectedFireAt.getTime(),
      "The latest live reminder rule fireAt must match its report and policy.",
    ],
  ];
}

function validateLatestIdentity(
  entry: IndexedRule,
  { report, policy }: RuleOwners,
  context: z.RefinementCtx,
): void {
  const { index, rule } = entry;
  if (!isLiveReport(report) || report.deadline === null) {
    requirePausedRule(entry, context);
    return;
  }

  // A live report may retain a paused latest rule when additive recovery finds
  // a target-only rule whose frozen schedule no longer matches the restored
  // report or policy. Reconciliation parks that rule atomically; requiring
  // active schedule identity here would make the resulting valid restore
  // snapshot impossible to export again. Active rules remain fully checked.
  if (rule.status !== "active") return;

  addFailedChecks({ path: ["reminderRules", index], context }, [
    ...policyMatchChecks(rule, policy),
    ...scheduleMatchChecks(rule, report.deadline, policy),
  ]);
  if (!reminderPolicyAppliesTo(policy, report.deadline)) {
    addIssue(
      context,
      ["reminderRules", index, "status"],
      "An active reminder rule requires an active policy validity window.",
    );
  }
}

function validateVersionGroup(
  entries: readonly IndexedRule[],
  { reportsById, policiesById }: RuleOwnersById,
  context: z.RefinementCtx,
): void {
  const sorted = [...entries].sort((left, right) => left.rule.version - right.rule.version);
  const latest = sorted.at(-1);
  if (!latest) return;
  sorted.forEach((entry, sequenceIndex) => {
    if (entry.rule.version !== sequenceIndex + 1) {
      addIssue(
        context,
        ["reminderRules", entry.index, "version"],
        "Reminder rule versions must form a contiguous sequence starting at 1.",
      );
    }
  });
  sorted.slice(0, -1).forEach((entry) => {
    if (entry.rule.status === "active") {
      addIssue(
        context,
        ["reminderRules", entry.index, "status"],
        "Superseded reminder rule versions must be paused.",
      );
    }
  });
  const report = reportsById.get(latest.rule.reportId);
  const policy = policiesById.get(latest.rule.policyId);
  if (report && policy) validateLatestIdentity(latest, { report, policy }, context);
}

function validateRules(
  snapshot: ReminderRecoverySnapshot,
  owners: RuleOwnersById,
  context: z.RefinementCtx,
): void {
  const indexedRules = snapshot.reminderRules.map((rule, index) => ({
    index,
    rule,
  }));
  indexedRules.forEach((entry) => {
    validateRuleOwners(entry, owners, context);
  });
  const groups = Map.groupBy(indexedRules, ({ rule }) => `${rule.reportId}\u0000${rule.policyId}`);
  groups.forEach((entries) => {
    validateVersionGroup(entries, owners, context);
  });
}

/** Adds cross-entity recovery issues without opening a restore transaction. */
export function validateReminderRecoveryReferences(
  snapshot: ReminderRecoverySnapshot,
  context: z.RefinementCtx,
): void {
  const owners: RuleOwnersById = {
    reportsById: new Map(snapshot.periods.map((row) => [row.id, row])),
    policiesById: new Map(snapshot.policies.map((row) => [row.id, row])),
  };
  const rulesById = new Map(snapshot.reminderRules.map((row) => [row.id, row]));
  validateRules(snapshot, owners, context);
  snapshot.reminderExecutions.forEach((execution, index) => {
    validateExecution({ execution, index }, rulesById, context);
  });
}
