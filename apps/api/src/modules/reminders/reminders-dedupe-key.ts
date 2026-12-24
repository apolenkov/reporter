// Single shape every requestReminderExecution caller must agree on:
// `${ruleId}:${kind}:${cycleDate}:${recipientEmail}`.

const ISO_DATE_LENGTH = 10;

export type ReminderDedupeKeyKind = "deadline" | "escalation";

export interface ReminderDedupeKeyParts {
  readonly ruleId: string;
  readonly kind: ReminderDedupeKeyKind;
  readonly cycleDate: string;
  readonly recipientEmail: string;
}

export function buildReminderDedupeKey(parts: ReminderDedupeKeyParts): string {
  return `${parts.ruleId}:${parts.kind}:${parts.cycleDate}:${parts.recipientEmail}`;
}

export interface ReturnedSectionEmailDedupeKeyParts {
  readonly reportSectionId: string;
  readonly sectionVersion: number;
  readonly reviewerId: string;
}

// One letter per returned section version by the same reviewer: a retried
// verdict deduplicates, while a resubmission bumps the judged version. A new
// reason on the same version rewrites the letter while it is still pending.
export function buildReturnedSectionEmailDedupeKey(
  parts: ReturnedSectionEmailDedupeKeyParts,
): string {
  return `${parts.reportSectionId}:returnedSection:${parts.sectionVersion}:${parts.reviewerId}`;
}

export function toReminderCycleDate(fireAt: Date): string {
  return fireAt.toISOString().slice(0, ISO_DATE_LENGTH);
}

export function resolveReminderDedupeKey(
  rule: { id: string },
  recipientEmail: string,
  payload: { kind: ReminderDedupeKeyKind; cycleDate: string },
): string {
  return buildReminderDedupeKey({
    ruleId: rule.id,
    kind: payload.kind,
    cycleDate: payload.cycleDate,
    recipientEmail,
  });
}
