import { Inject, Injectable, Logger } from "@nestjs/common";
import {
  type AdminReminderExecution,
  type AdminReminderRule,
  type UserSession,
} from "@weeklyreport/shared";

import { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import type {
  ClaimedReminderExecution,
  ClaimedReturnedSectionEmail,
  ReminderExecutionRecordResult,
  ReminderReturnedSectionQueuePayload,
  ReturnedSectionEmailCandidate,
  ReturnedSectionEmailContext,
  ReturnedSectionEmailRecordResult,
  StuckReturnedSectionEmails,
} from "../reminders-3/reminders.types.js";
import type {
  DueDeadlineRule,
  DueEscalationRule,
  RemindersRepository,
} from "../reminders-3/reminders.types.js";
import { claimReturnedSectionEmailForSending } from "../reminders-3/returned-section-email.claim.js";
import {
  insertReturnedSectionEmailOnConflict,
  listStuckQueuedReturnedSectionEmails,
  markReturnedSectionEmailFailed,
  markReturnedSectionEmailSent,
  markStuckSendingReturnedSectionUncertain,
  queryReturnedSectionEmailContext,
  recordReturnedSectionEmailAction,
  releaseReturnedSectionEmailClaim,
} from "../reminders-3/returned-section-email.prisma-query.js";
import {
  queryDueDeadlineRules,
  queryDueEscalationRules,
} from "../reminders-due-rules.prisma-query.js";
import {
  insertExecutionOnConflict,
  listStuckQueuedExecutions,
  markExecutionFailed,
  markExecutionSent,
  markStuckSendingUncertain,
  queryExecutionByDedupeKey,
  queryExecutionById,
  queryExecutionQueuePayload,
  queryExecutionsPage,
  releaseExecutionClaim,
  transitionExecutionToSending,
} from "../reminders-editable-report/reminders-execution.prisma-query.js";
import type { ExecutionPageRequest } from "../reminders-editable-report/reminders-execution-pagination.js";
import type { ReminderQueuePayload } from "../reminders-editable-report/reminders-queue-payload.js";
import {
  queryReminderRule,
  queryRulePeriodLabel,
} from "../reminders-queue-payload/reminders-rule.prisma-query.js";
import {
  queryActiveRuleForDispatch,
  queryDraftSectionsForDispatch,
  queryInScopeLeadId,
  queryInScopeSectionAuthorEmails,
  queryInScopeSectionId,
  queryRuleReportId,
} from "../reminders-queue-payload/reminders-scope.prisma-query.js";

@Injectable()
export class RemindersPrismaRepository implements RemindersRepository {
  private readonly logger = new Logger(RemindersPrismaRepository.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  readonly findDueDeadlineRules = (now: Date): Promise<DueDeadlineRule[]> => {
    return queryDueDeadlineRules(this.prisma, now);
  };

  readonly findDueEscalationRules = (now: Date): Promise<DueEscalationRule[]> => {
    return queryDueEscalationRules(this.prisma, now, this.logger);
  };

  readonly getRuleReportId = (ruleId: string): Promise<string | null> => {
    return queryRuleReportId(this.prisma, ruleId);
  };

  readonly findInScopeSectionId = (
    session: UserSession,
    reportId: string,
  ): Promise<string | null> => {
    return queryInScopeSectionId(this.prisma, session, reportId);
  };

  readonly listInScopeSectionAuthorEmails = (
    session: UserSession,
    reportId: string,
  ): Promise<string[]> => {
    return queryInScopeSectionAuthorEmails(this.prisma, session, reportId);
  };

  readonly findInScopeLeadId = (session: UserSession, leadId: string): Promise<string | null> => {
    return queryInScopeLeadId(this.prisma, session, leadId);
  };

  readonly findActiveRuleForDispatch = (
    reportId: string,
    ruleId: string,
  ): Promise<{ id: string; fireAt: Date; deadline: Date } | null> => {
    return queryActiveRuleForDispatch(this.prisma, reportId, ruleId);
  };

  readonly findDraftSectionsForDispatch = (
    session: UserSession,
    reportId: string,
    leadId?: string,
  ): Promise<{ email: string; name: string; notificationOptOut: boolean }[]> => {
    return queryDraftSectionsForDispatch(this.prisma, session, { reportId, leadId });
  };

  readonly getRule = (ruleId: string): Promise<AdminReminderRule | null> => {
    return queryReminderRule(this.prisma, ruleId);
  };

  readonly getRulePeriodLabel = (ruleId: string): Promise<string | null> => {
    return queryRulePeriodLabel(this.prisma, ruleId);
  };

  readonly findExecutionByDedupeKey = (
    dedupeKey: string,
  ): Promise<AdminReminderExecution | null> => {
    return queryExecutionByDedupeKey(this.prisma, dedupeKey);
  };

  readonly markExecutionSent = (
    executionId: string,
    sentAt: Date,
  ): Promise<AdminReminderExecution | null> => {
    return markExecutionSent(this.prisma, executionId, sentAt);
  };

  readonly insertExecutionOnConflict = (
    execution: AdminReminderExecution,
    payload: ReminderQueuePayload,
    allowFailedRevival?: boolean,
  ): Promise<ReminderExecutionRecordResult> => {
    return insertExecutionOnConflict(this.prisma, execution, {
      queuePayload: payload,
      allowFailedRevival,
    });
  };

  readonly getExecutionQueuePayload = (executionId: string): Promise<ReminderQueuePayload | null> =>
    queryExecutionQueuePayload(this.prisma, executionId);

  readonly transitionExecutionToSending = (
    executionId: string,
  ): Promise<ClaimedReminderExecution | null> => {
    return transitionExecutionToSending(this.prisma, executionId);
  };

  readonly releaseExecutionClaim = (executionId: string): Promise<void> => {
    return releaseExecutionClaim(this.prisma, executionId);
  };

  readonly markExecutionFailed = (executionId: string, errorMessage: string): Promise<void> => {
    return markExecutionFailed(this.prisma, executionId, errorMessage);
  };

  readonly listStuckQueuedExecutions = (olderThan: Date): Promise<AdminReminderExecution[]> => {
    return listStuckQueuedExecutions(this.prisma, olderThan);
  };

  readonly markStuckSendingUncertain = (olderThan: Date): Promise<number> => {
    return markStuckSendingUncertain(this.prisma, olderThan);
  };

  readonly getExecution = (executionId: string): Promise<AdminReminderExecution | null> => {
    return queryExecutionById(this.prisma, executionId);
  };

  readonly listExecutions = (
    ruleId: string,
    page: ExecutionPageRequest,
  ): Promise<AdminReminderExecution[]> => {
    return queryExecutionsPage(this.prisma, ruleId, page);
  };

  readonly getReturnedSectionEmailContext = (input: {
    readonly reportSectionId: string;
    readonly reviewerId: string;
  }): Promise<ReturnedSectionEmailContext | null> => {
    return queryReturnedSectionEmailContext(this.prisma, input);
  };

  readonly insertReturnedSectionEmailOnConflict = (
    candidate: ReturnedSectionEmailCandidate,
    payload: ReminderReturnedSectionQueuePayload,
  ): Promise<ReturnedSectionEmailRecordResult> => {
    return insertReturnedSectionEmailOnConflict(this.prisma, candidate, payload);
  };

  readonly recordReturnedSectionEmailAction = (
    candidate: ReturnedSectionEmailCandidate,
    correlationId: string,
  ): Promise<void> => {
    return recordReturnedSectionEmailAction(this.prisma, candidate, correlationId);
  };

  readonly claimReturnedSectionEmailForSending = (
    executionId: string,
  ): Promise<ClaimedReturnedSectionEmail | null> => {
    return claimReturnedSectionEmailForSending(this.prisma, executionId);
  };

  readonly markReturnedSectionEmailSent = (executionId: string, sentAt: Date): Promise<boolean> => {
    return markReturnedSectionEmailSent(this.prisma, executionId, sentAt);
  };

  readonly markReturnedSectionEmailFailed = (
    executionId: string,
    errorMessage: string,
  ): Promise<void> => {
    return markReturnedSectionEmailFailed(this.prisma, executionId, errorMessage);
  };

  readonly releaseReturnedSectionEmailClaim = (executionId: string): Promise<void> => {
    return releaseReturnedSectionEmailClaim(this.prisma, executionId);
  };

  readonly listStuckQueuedReturnedSectionEmails = (
    olderThan: Date,
  ): Promise<StuckReturnedSectionEmails> => {
    return listStuckQueuedReturnedSectionEmails(this.prisma, olderThan);
  };

  readonly markStuckSendingReturnedSectionUncertain = (olderThan: Date): Promise<number> => {
    return markStuckSendingReturnedSectionUncertain(this.prisma, olderThan);
  };
}
