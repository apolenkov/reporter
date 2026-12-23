import type { z } from "zod";

import type {
  AdminSnapshotReminderExecution,
  AdminSnapshotReminderRule,
} from "../reminder-recovery.schema.js";

const ISO_DATE_LENGTH = 10;

// Mandatory dates may be null here: the field schemas reject null on their own
// paths before this cross-reference pass, and the checks below never
// dereference them.
/** Snapshot rule as seen by the cross-reference pass. */
export type RecoveryRule = Omit<AdminSnapshotReminderRule, "deadline" | "fireAt"> & {
  readonly deadline: Date | null;
  readonly fireAt: Date | null;
};

/** Snapshot execution as seen by the cross-reference pass. */
export type RecoveryExecution = Omit<AdminSnapshotReminderExecution, "scheduledFor"> & {
  readonly scheduledFor: Date | null;
};

/** One field check: the field, whether it failed, and the issue message. */
export type FieldCheck = readonly [field: string, invalid: boolean, message: string];

interface IssueTarget {
  readonly path: readonly (string | number)[];
  readonly context: z.RefinementCtx;
}

interface IndexedExecution {
  readonly index: number;
  readonly execution: RecoveryExecution;
}

interface ScheduledRule {
  readonly rule: RecoveryRule;
  readonly scheduledFor: Date;
  readonly fireAt: Date;
}

type QueuePayload = RecoveryExecution["queuePayload"];
type DeadlinePayload = Extract<QueuePayload, { kind: "deadline" }>;
type EscalationPayload = Extract<QueuePayload, { kind: "escalation" }>;

/** Adds one custom issue at a copy of the path. */
export function addIssue(
  context: z.RefinementCtx,
  path: readonly (string | number)[],
  message: string,
): void {
  context.addIssue({ code: "custom", path: [...path], message });
}

/** Adds an issue for every failed field check, in list order. */
export function addFailedChecks(
  { path, context }: IssueTarget,
  checks: readonly FieldCheck[],
): void {
  checks.forEach(([field, invalid, message]) => {
    if (invalid) addIssue(context, [...path, field], message);
  });
}

function readPathname(url: string): string | null {
  try {
    return new URL(url).pathname;
  } catch {
    // The payload schema already reports the malformed URL at its own path.
    return null;
  }
}

function validateDeadlinePayload(
  payload: DeadlinePayload,
  expected: { readonly deadline: number; readonly reportId: string },
  { path, context }: IssueTarget,
): void {
  if (new Date(payload.deadlineIso).getTime() !== expected.deadline) {
    addIssue(
      context,
      [...path, "queuePayload", "deadlineIso"],
      "Deadline reminder payload must retain its immutable rule deadline.",
    );
  }
  const pathname = readPathname(payload.sectionUrl);
  if (pathname === null) return;
  if (!pathname.endsWith(`/lead/report/${expected.reportId}`)) {
    addIssue(
      context,
      [...path, "queuePayload", "sectionUrl"],
      "Deadline reminder URL must reference its report.",
    );
  }
}

function validateEscalationPayload(
  payload: EscalationPayload,
  deadline: number,
  { path, context }: IssueTarget,
): void {
  if (payload.lateLeads.some((lead) => new Date(lead.deadlineIso).getTime() !== deadline)) {
    addIssue(
      context,
      [...path, "queuePayload", "lateLeads"],
      "Escalation reminder payload must retain its immutable rule deadline.",
    );
  }
}

function validatePayloadSchedule(
  execution: RecoveryExecution,
  ruleDeadline: Date,
  target: IssueTarget,
): void {
  const deadline = ruleDeadline.getTime();
  const { queuePayload, reportId } = execution;
  if (queuePayload.kind === "deadline") {
    validateDeadlinePayload(queuePayload, { deadline, reportId }, target);
    return;
  }
  validateEscalationPayload(queuePayload, deadline, target);
}

function executionRuleChecks(
  execution: RecoveryExecution,
  { rule, scheduledFor, fireAt }: ScheduledRule,
): readonly FieldCheck[] {
  const cycleDate = scheduledFor.toISOString().slice(0, ISO_DATE_LENGTH);
  const dedupeKey = `${rule.id}:${rule.kind}:${cycleDate}:${execution.recipientEmail}`;
  return [
    [
      "reportId",
      execution.reportId !== rule.reportId,
      "Reminder execution reportId must match its rule.",
    ],
    [
      "scheduledFor",
      scheduledFor.getTime() !== fireAt.getTime(),
      "Reminder execution schedule must match its immutable rule fireAt.",
    ],
    [
      "queuePayload",
      execution.queuePayload.kind !== rule.kind || execution.queuePayload.cycleDate !== cycleDate,
      "Reminder execution payload must match its rule kind and cycle.",
    ],
    [
      "dedupeKey",
      execution.dedupeKey !== dedupeKey,
      "Reminder execution dedupeKey must match its rule, payload, and recipient.",
    ],
  ];
}

/** Checks one execution against the rule that scheduled it. */
export function validateExecution(
  { execution, index }: IndexedExecution,
  rulesById: ReadonlyMap<string, RecoveryRule>,
  context: z.RefinementCtx,
): void {
  const target: IssueTarget = { path: ["reminderExecutions", index], context };
  const rule = rulesById.get(execution.ruleId);
  if (!rule) {
    addIssue(
      context,
      [...target.path, "ruleId"],
      "Reminder execution ruleId must reference a snapshot rule.",
    );
    return;
  }
  // A null mandatory date is already rejected on its own field; the derived
  // checks below need every date, so this row's cross-checks are skipped.
  const { scheduledFor } = execution;
  const { fireAt, deadline } = rule;
  if (!scheduledFor || !fireAt || !deadline) return;
  addFailedChecks(target, executionRuleChecks(execution, { rule, scheduledFor, fireAt }));
  validatePayloadSchedule(execution, deadline, target);
}
