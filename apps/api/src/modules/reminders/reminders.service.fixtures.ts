import type {
  AdminReminderExecution,
  AdminReminderRule,
} from "@weeklyreport/shared";

import { unusedRemindersRepositoryStubs } from "./__tests__/reminders-scope.repository-stub.js";
import type { RemindersRepository } from "./reminders.types";

export const activeRule: AdminReminderRule = {
  id: "66666666-6666-4666-8666-666666666666",
  reportId: "22222222-2222-4222-8222-222222222222",
  kind: "deadline",
  fireAt: new Date("2026-04-10T09:00:00.000Z"),
  timezone: "Europe/Moscow",
  status: "active",
  version: 1,
  policyId: "99999999-9999-4999-8999-999999999999",
};

export const pausedRule: AdminReminderRule = {
  ...activeRule,
  id: "77777777-7777-4777-8777-777777777777",
  status: "paused",
};

export const testPayload = {
  contractVersion: 1 as const,
  kind: "deadline" as const,
  cycleDate: "2026-04-10",
  leadName: "Test Lead",
  reportPeriod: "2026-04-07 → 2026-04-13",
  deadlineIso: "2026-04-10T09:00:00.000Z",
  sectionUrl:
    "http://localhost:3000/lead/report/22222222-2222-4222-8222-222222222222",
  organization: {
    shortName: "Demo",
    fullName: "Example Software Department",
  },
};

export function createRepository(
  initialRule: AdminReminderRule,
): RemindersRepository {
  const executions = new Map<string, AdminReminderExecution>();

  return {
    ...unusedRemindersRepositoryStubs(),
    findExecutionByDedupeKey(dedupeKey: string) {
      for (const execution of executions.values()) {
        if (execution.dedupeKey === dedupeKey) {
          return Promise.resolve(structuredClone(execution));
        }
      }

      return Promise.resolve(null);
    },
    getRule(ruleId: string) {
      if (ruleId === initialRule.id) {
        return Promise.resolve(structuredClone(initialRule));
      }

      return Promise.resolve(null);
    },
    insertExecutionOnConflict(execution: AdminReminderExecution) {
      for (const existing of executions.values()) {
        if (existing.dedupeKey === execution.dedupeKey) {
          return Promise.resolve({
            execution: structuredClone(existing),
            outcome: "deduplicated" as const,
          });
        }
      }
      executions.set(execution.id, structuredClone(execution));
      return Promise.resolve({
        execution: structuredClone(execution),
        outcome: "created" as const,
      });
    },
    getExecutionQueuePayload() {
      return Promise.resolve(structuredClone(testPayload));
    },
    getExecution(executionId: string) {
      const execution = executions.get(executionId);
      return Promise.resolve(execution ? structuredClone(execution) : null);
    },
    listExecutions(ruleId: string) {
      return Promise.resolve(
        [...executions.values()]
          .filter((execution) => execution.ruleId === ruleId)
          .map((execution) => structuredClone(execution)),
      );
    },
    transitionExecutionToSending(executionId: string) {
      const execution = executions.get(executionId);
      if (execution?.status !== "queued") return Promise.resolve(null);
      executions.set(executionId, { ...execution, status: "sending" });
      return Promise.resolve({
        recipientEmail: execution.recipientEmail,
        queuePayload: structuredClone(testPayload),
      });
    },
    markExecutionSent(executionId: string, sentAt: Date) {
      const execution = executions.get(executionId);
      if (execution?.status !== "sending") return Promise.resolve(null);
      const sent = { ...execution, status: "sent" as const, sentAt };
      executions.set(executionId, sent);
      return Promise.resolve(structuredClone(sent));
    },
  };
}
