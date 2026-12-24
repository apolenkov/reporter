import {
  type AdminReminderExecution,
  type AdminReminderRule,
  type OrganizationBrand,
  type ReportSectionStatus,
  type Role,
} from "@weeklyreport/shared";

import type { EscalationGroupDigest } from "../reminders-editable-report/reminders-escalation-grouping.js";
import type { ExecutionPageRequest } from "../reminders-editable-report/reminders-execution-pagination.js";
import type { ReminderQueuePayload } from "../reminders-editable-report/reminders-queue-payload.js";
import { type RemindersScopeRepository } from "../reminders-queue-payload/reminders-scope.types.js";

export interface RemindersRepository extends RemindersScopeRepository {
  readonly getRule: (ruleId: string) => Promise<AdminReminderRule | null>;
  readonly findExecutionByDedupeKey: (dedupeKey: string) => Promise<AdminReminderExecution | null>;
  readonly markExecutionSent: (
    executionId: string,
    sentAt: Date,
  ) => Promise<AdminReminderExecution | null>;
  // One locked lifecycle decision: create, explicitly revive, or deduplicate.
  readonly insertExecutionOnConflict: (
    execution: AdminReminderExecution,
    payload: ReminderQueuePayload,
    allowFailedRevival?: boolean,
  ) => Promise<ReminderExecutionRecordResult>;
  readonly getExecutionQueuePayload: (executionId: string) => Promise<ReminderQueuePayload | null>;
  // CAS queued → sending; returns only the durable recipient/render payload.
  readonly transitionExecutionToSending: (
    executionId: string,
  ) => Promise<ClaimedReminderExecution | null>;
  // Terminal failed; never overwrites an already-sent row.
  readonly markExecutionFailed: (executionId: string, errorMessage: string) => Promise<void>;
  readonly getRulePeriodLabel: (ruleId: string) => Promise<string | null>;
  // Undo sending claim for retryable failure; no-op if already sent/failed.
  readonly releaseExecutionClaim: (executionId: string) => Promise<void>;
  // SMTP outcome is unknowable after a worker crash; terminalize stale
  // `sending` rows as explicit delivery-uncertain failures for manual review.
  readonly markStuckSendingUncertain: (olderThan: Date) => Promise<number>;
  readonly getExecution: (executionId: string) => Promise<AdminReminderExecution | null>;
  readonly listExecutions: (
    ruleId: string,
    page: ExecutionPageRequest,
  ) => Promise<AdminReminderExecution[]>;
  // Returned-section letter outbox: same queue lifecycle, separate return identity.
  readonly getReturnedSectionEmailContext: (input: {
    readonly reportSectionId: string;
    readonly reviewerId: string;
  }) => Promise<ReturnedSectionEmailContext | null>;
  readonly insertReturnedSectionEmailOnConflict: (
    candidate: ReturnedSectionEmailCandidate,
    payload: ReminderReturnedSectionQueuePayload,
  ) => Promise<ReturnedSectionEmailRecordResult>;
  readonly recordReturnedSectionEmailAction: (
    candidate: ReturnedSectionEmailCandidate,
    correlationId: string,
  ) => Promise<void>;
  readonly claimReturnedSectionEmailForSending: (
    executionId: string,
  ) => Promise<ClaimedReturnedSectionEmail | null>;
  readonly markReturnedSectionEmailSent: (executionId: string, sentAt: Date) => Promise<boolean>;
  readonly markReturnedSectionEmailFailed: (
    executionId: string,
    errorMessage: string,
  ) => Promise<void>;
  readonly releaseReturnedSectionEmailClaim: (executionId: string) => Promise<void>;
  readonly listStuckQueuedReturnedSectionEmails: (
    olderThan: Date,
  ) => Promise<StuckReturnedSectionEmails>;
  readonly markStuckSendingReturnedSectionUncertain: (olderThan: Date) => Promise<number>;
}

export interface ReminderExecutionRecordResult {
  readonly execution: AdminReminderExecution;
  readonly outcome: "created" | "revived" | "deduplicated";
}

export type ReminderExecutionResult =
  | {
      readonly execution: AdminReminderExecution;
      readonly outcome: "created" | "revived" | "deduplicated" | "failed";
    }
  | { readonly execution: null; readonly outcome: "skipped" };

export interface ClaimedReminderExecution {
  readonly recipientEmail: string;
  readonly queuePayload: ReminderQueuePayload;
}

// Draft-section leads for a due deadline rule; opt-out skips deadline only.
export interface DueDeadlineRule {
  readonly id: string;
  readonly reportId: string;
  readonly fireAt: Date;
  readonly deadline: Date;
  readonly reportPeriodLabel: string;
  readonly recipients: readonly {
    readonly userId: string;
    readonly email: string;
    readonly name: string;
    readonly notificationOptOut: boolean;
  }[];
}

// One digest per group head; fires while leads are still draft (pre-publish).
export interface DueEscalationRule {
  readonly id: string;
  readonly reportId: string;
  readonly fireAt: Date;
  readonly reportPeriodLabel: string;
  readonly groups: readonly EscalationGroupDigest[];
}

// Organization is snapshotted at enqueue so mid-flight brand edits do not
// affect already-queued emails.
export interface DeadlineReminderPayload {
  readonly kind: "deadline";
  readonly cycleDate: string; // ISO YYYY-MM-DD UTC of the fireAt deadline
  readonly leadName: string;
  readonly reportPeriod: string;
  readonly deadlineIso: string;
  readonly sectionUrl: string;
  readonly organization: OrganizationBrand;
}

export interface EscalationReminderPayload {
  readonly kind: "escalation";
  readonly cycleDate: string; // ISO YYYY-MM-DD UTC of the escalation fireAt
  readonly headName: string;
  readonly reportPeriod: string;
  readonly dashboardUrl?: string | undefined; // absent in executions stored before the links
  readonly lateLeads: readonly {
    readonly leadName: string;
    readonly sectionTitle: string;
    readonly deadlineIso: string;
    readonly sectionUrl?: string | undefined;
  }[];
  readonly organization: OrganizationBrand;
}

export type ReminderExecutionPayload = DeadlineReminderPayload | EscalationReminderPayload;

export interface ReturnedSectionEmailRequest {
  readonly reportSectionId: string;
  readonly reviewerId: string;
  readonly sectionVersion: number;
  readonly reason: string;
}

export interface ReturnedSectionEmailContext {
  readonly settingsEnabled: boolean;
  readonly reportSectionId: string;
  readonly sectionStatus: ReportSectionStatus;
  readonly reportId: string;
  readonly reportPeriod: string;
  readonly lead: {
    readonly id: string;
    readonly name: string;
    readonly email: string;
    readonly isActive: boolean;
    readonly notificationOptOut: boolean;
  };
  readonly reviewerName: string;
  readonly reviewerRole: Role;
}

export interface ReturnedSectionEmailCandidate {
  readonly id: string;
  readonly reportSectionId: string;
  readonly reviewerId: string;
  readonly reviewerRole: Role;
  readonly sectionVersion: number;
  readonly recipientEmail: string;
  readonly dedupeKey: string;
}

export interface ReturnedSectionEmailRecord {
  readonly id: string;
  readonly reportSectionId: string;
  readonly reviewerId: string;
  readonly sectionVersion: number;
  readonly recipientEmail: string;
  readonly dedupeKey: string;
  readonly status: "pending" | "sending" | "sent" | "failed";
  readonly sentAt: Date | null;
  readonly errorMessage: string | null;
  readonly queuePayload: ReminderReturnedSectionQueuePayload;
}

export interface ReturnedSectionEmailRecordResult {
  readonly record: ReturnedSectionEmailRecord;
  readonly outcome: "created" | "revived" | "deduplicated";
}

export interface StuckReturnedSectionEmails {
  readonly records: readonly ReturnedSectionEmailRecord[];
  // Rows whose stored payload no longer fits the contract.
  readonly unreadableIds: readonly string[];
}

export interface ClaimedReturnedSectionEmail {
  readonly recipientEmail: string;
  readonly queuePayload: ReminderReturnedSectionQueuePayload;
}

interface ReminderReturnedSectionPayload {
  readonly kind: "returnedSection";
  readonly leadName: string;
  readonly reviewerName: string;
  readonly reportPeriod: string;
  readonly reason: string;
  readonly sectionUrl: string;
  readonly organization: OrganizationBrand;
}

export type ReminderReturnedSectionQueuePayload = ReminderReturnedSectionPayload & {
  readonly contractVersion: 1;
};

export type ReturnedSectionEmailPayload = ReminderReturnedSectionPayload;
