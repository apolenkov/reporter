import type { ReminderDispatchResult, UserSession } from "@weeklyreport/shared";

import { errorMessage } from "../../../lib/dev-auth-fence/error-message.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import { ReminderScopeError } from "../reminders/reminders.errors.js";
import type { ReminderExecutionResult } from "../reminders-3/reminders.types.js";
import type { RemindersScopeRepository } from "./reminders-scope.types.js";

const REMINDER_RULE_OUT_OF_SCOPE_MESSAGE = "reminder-rule-out-of-scope";

type SectionDispatchOutcome = "alreadyRequested" | "queued" | "failed" | "skipped";

function tallyDispatchOutcomes(
  outcomes: readonly SectionDispatchOutcome[],
): ReminderDispatchResult {
  return {
    queued: outcomes.filter((outcome) => outcome === "queued").length,
    alreadyRequested: outcomes.filter((outcome) => outcome === "alreadyRequested").length,
    failed: outcomes.filter((outcome) => outcome === "failed").length,
    skipped: outcomes.filter((outcome) => outcome === "skipped").length,
  };
}

function noDispatchResult(reason: string): ReminderDispatchResult {
  return { queued: 0, alreadyRequested: 0, failed: 0, skipped: 0, reason };
}

/** One manual dispatch target: a report and its rule, optionally narrowed to one lead. */
export interface DispatchPendingRemindersTarget {
  readonly reportId: string;
  readonly ruleId: string;
  readonly leadId?: string | undefined;
}

/** One manual reminder to request for a section author. */
export interface ScopedReminderRequest {
  readonly ruleId: string;
  readonly recipientEmail: string;
  readonly deadline: Date;
  readonly leadName?: string | undefined;
}

// Scope-authorization + dispatch for the reminders namespace. requestReminderExecution
// is a callback so counters classify on the atomic insert outcome.
export class RemindersScopeService {
  constructor(
    private readonly repository: RemindersScopeRepository,
    private readonly requestReminderExecution: (
      request: ScopedReminderRequest,
    ) => Promise<ReminderExecutionResult>,
    private readonly logger: AppLogger,
  ) {}

  // Fail closed: missing/reportless rule is out of reach for non-admin.
  private async resolveScopedReportId(ruleId: string): Promise<string> {
    const reportId = await this.repository.getRuleReportId(ruleId);
    if (!reportId) {
      throw new ReminderScopeError(REMINDER_RULE_OUT_OF_SCOPE_MESSAGE);
    }
    return reportId;
  }

  private async assertReportHasInScopeSection(
    session: UserSession,
    reportId: string,
  ): Promise<void> {
    const sectionId = await this.repository.findInScopeSectionId(session, reportId);
    if (!sectionId) {
      throw new ReminderScopeError(REMINDER_RULE_OUT_OF_SCOPE_MESSAGE);
    }
  }

  // Authorize against the User row: in-scope lead may have no section yet.
  private async assertLeadInScope(session: UserSession, leadId: string): Promise<void> {
    const scopedLeadId = await this.repository.findInScopeLeadId(session, leadId);
    if (!scopedLeadId) {
      throw new ReminderScopeError("lead-out-of-scope");
    }
  }

  // Admin: unfiltered. Else in-scope authors + caller's email (escalation digests).
  async resolveExecutionsRecipientAllowlist(
    session: UserSession,
    ruleId: string,
  ): Promise<ReadonlySet<string> | null> {
    if (session.role === "admin") return null;
    const reportId = await this.resolveScopedReportId(ruleId);
    const emails = await this.repository.listInScopeSectionAuthorEmails(session, reportId);
    if (emails.length === 0) {
      throw new ReminderScopeError(REMINDER_RULE_OUT_OF_SCOPE_MESSAGE);
    }
    return new Set([...emails, session.email]);
  }

  // Fail closed on scope before rule resolution (no rule-existence oracle).
  async dispatchPendingReminders(
    session: UserSession,
    target: DispatchPendingRemindersTarget,
  ): Promise<ReminderDispatchResult> {
    const { reportId, ruleId, leadId } = target;
    if (session.role !== "admin") {
      await this.assertReportHasInScopeSection(session, reportId);
    }
    if (leadId !== undefined) {
      await this.assertLeadInScope(session, leadId);
    }
    const rule = await this.repository.findActiveRuleForDispatch(reportId, ruleId);
    if (!rule) return noDispatchResult("no-active-rule");
    const draftSections = await this.repository.findDraftSectionsForDispatch(
      session,
      reportId,
      leadId,
    );
    if (leadId !== undefined && draftSections.length === 0)
      return noDispatchResult("no-matching-section");
    return this.dispatchDraftSections(rule, draftSections);
  }

  // Include the enqueue outcome; a persisted failure is never a successful request.
  private async classifySectionDispatch(
    rule: { id: string; fireAt: Date; deadline: Date },
    section: { email: string; name?: string; notificationOptOut: boolean },
  ): Promise<SectionDispatchOutcome> {
    if (section.notificationOptOut) return "skipped";
    const { outcome } = await this.requestReminderExecution({
      ruleId: rule.id,
      recipientEmail: section.email,
      deadline: rule.deadline,
      leadName: section.name,
    });
    if (outcome === "skipped") return "skipped";
    if (outcome === "failed") return "failed";
    return outcome === "deduplicated" ? "alreadyRequested" : "queued";
  }

  // Sequential so enqueue/revive outcomes resolve in deterministic order; the
  // loop (not recursion, not per-step acc copies) keeps a deep recipient set
  // flat — one await per section, O(n) memory.
  private async dispatchDraftSections(
    rule: { id: string; fireAt: Date; deadline: Date },
    draftSections: readonly {
      email: string;
      name?: string;
      notificationOptOut: boolean;
    }[],
  ): Promise<ReminderDispatchResult> {
    const outcomes: SectionDispatchOutcome[] = [];
    for (const section of draftSections) {
      try {
        outcomes.push(await this.classifySectionDispatch(rule, section));
      } catch (error: unknown) {
        this.logger.error("manual reminder request failed", {
          ruleId: rule.id,
          error: errorMessage(error),
        });
        outcomes.push("failed");
      }
    }
    return tallyDispatchOutcomes(outcomes);
  }
}
