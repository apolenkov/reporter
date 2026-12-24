import type { AdminReminderExecution } from "@weeklyreport/shared";
import { vi } from "vitest";

import type {
  RemindersRepository,
  ReturnedSectionEmailRecord,
} from "../reminders-3/reminders.types.js";

function unusedReturnedSectionStubs() {
  return {
    getReturnedSectionEmailContext: vi.fn().mockResolvedValue(null),
    insertReturnedSectionEmailOnConflict: vi.fn().mockResolvedValue({
      record: {} as ReturnedSectionEmailRecord,
      outcome: "deduplicated" as const,
    }),
    recordReturnedSectionEmailAction: vi.fn().mockResolvedValue(undefined),
    claimReturnedSectionEmailForSending: vi.fn().mockResolvedValue(null),
    markReturnedSectionEmailSent: vi.fn().mockResolvedValue(false),
    markReturnedSectionEmailFailed: vi.fn().mockResolvedValue(undefined),
    releaseReturnedSectionEmailClaim: vi.fn().mockResolvedValue(undefined),
    listStuckQueuedReturnedSectionEmails: vi
      .fn()
      .mockResolvedValue({ records: [], unreadableIds: [] }),
    markStuckSendingReturnedSectionUncertain: vi.fn().mockResolvedValue(0),
  };
}

export function unusedRemindersRepositoryStubs(): RemindersRepository {
  return {
    getRule: vi.fn().mockResolvedValue(null),
    getRulePeriodLabel: vi.fn().mockResolvedValue(null),
    findExecutionByDedupeKey: vi.fn().mockResolvedValue(null),
    markExecutionSent: vi.fn().mockResolvedValue(null),
    insertExecutionOnConflict: vi.fn((execution: AdminReminderExecution) =>
      Promise.resolve({ execution, outcome: "created" as const }),
    ),
    transitionExecutionToSending: vi.fn().mockResolvedValue(null),
    markExecutionFailed: vi.fn().mockResolvedValue(undefined),
    releaseExecutionClaim: vi.fn().mockResolvedValue(undefined),
    markStuckSendingUncertain: vi.fn().mockResolvedValue(0),
    getExecution: vi.fn().mockResolvedValue(null),
    getExecutionQueuePayload: vi.fn().mockResolvedValue(null),
    listExecutions: vi.fn().mockResolvedValue([]),
    getRuleReportId: vi.fn().mockResolvedValue(null),
    findInScopeSectionId: vi.fn().mockResolvedValue(null),
    listInScopeSectionAuthorEmails: vi.fn().mockResolvedValue([]),
    findInScopeLeadId: vi.fn().mockResolvedValue(null),
    findActiveRuleForDispatch: vi.fn().mockResolvedValue(null),
    findDraftSectionsForDispatch: vi.fn().mockResolvedValue([]),
    ...unusedReturnedSectionStubs(),
  };
}
