import type { AdminReminderExecution, AdminReminderRule } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger";
import type {
  DueDeadlineRule,
  DueEscalationRule,
  RemindersRepository,
} from "../reminders-3/reminders.types";
import {
  activeRule,
  createServiceRepo,
  fakeOrganizationService,
  reportDeadline,
  reportId,
  ruleId,
  schedulerTestEnv,
} from "../tests/reminders-scheduler-harness.js";
import { unusedRemindersRepositoryStubs } from "../tests/reminders-scope.repository-stub.js";
import { RemindersScheduler } from "./reminders.scheduler";
import { RemindersService } from "./reminders.service";

describe("RemindersScheduler — escalation dispatch", () => {
  const escalationRuleId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const escalationActiveRule: AdminReminderRule = {
    id: escalationRuleId,
    reportId,
    kind: "escalation",
    fireAt: new Date("2026-04-19T17:00:00.000Z"), // T+2h after deadline
    timezone: "UTC",
    status: "active",
    version: 1,
    policyId: "99999999-9999-4999-8999-999999999999",
  };

  function makeEscalationRule(
    leads: {
      leadId: string;
      leadName: string;
      sectionTitle: string;
      deadlineIso: string;
    }[],
  ): DueEscalationRule {
    return {
      id: escalationRuleId,
      reportId,
      fireAt: escalationActiveRule.fireAt,
      reportPeriodLabel: "2026-04-13 → 2026-04-19",
      groups: [
        {
          head: {
            userId: "h1",
            email: "head@test.local",
            name: "Department Head",
          },
          lateLeads: leads,
        },
      ],
    };
  }

  function makeEscalationServiceRepo(): RemindersRepository {
    const executions = new Map<string, AdminReminderExecution>();
    return {
      ...unusedRemindersRepositoryStubs(),
      getRule(rid) {
        return Promise.resolve(
          rid === escalationRuleId ? structuredClone(escalationActiveRule) : null,
        );
      },
      findExecutionByDedupeKey(dedupeKey) {
        for (const exec of executions.values()) {
          if (exec.dedupeKey === dedupeKey) return Promise.resolve(structuredClone(exec));
        }
        return Promise.resolve(null);
      },
      insertExecutionOnConflict(execution) {
        for (const exec of executions.values()) {
          if (exec.dedupeKey === execution.dedupeKey) {
            return Promise.resolve({
              execution: structuredClone(exec),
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
      getExecution(id) {
        return Promise.resolve(executions.get(id) ?? null);
      },
      listExecutions(rid) {
        return Promise.resolve([...executions.values()].filter((e) => e.ruleId === rid));
      },
    };
  }

  let queueAdds: { name: string; data: Record<string, unknown> }[];
  let fakeQueue: { enqueue: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    queueAdds = [];
    fakeQueue = {
      enqueue: vi.fn(
        // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
        (_executionId: string, data: Record<string, unknown>, delivery: { context: object }) => {
          queueAdds.push({ name: "send", data: { ...data, ...delivery.context } });
          return Promise.resolve();
        },
      ),
    };
  });

  it("head with N late leads gets exactly ONE digest email per cycle (twice-fired tick is idempotent)", async () => {
    const lateLeads = [
      {
        leadId: "lead-alpha",
        leadName: "Alpha",
        sectionTitle: "Backend",
        deadlineIso: "2026-04-19T15:00:00.000Z",
      },
      {
        leadId: "lead-beta",
        leadName: "Beta",
        sectionTitle: "Frontend",
        deadlineIso: "2026-04-19T15:00:00.000Z",
      },
      {
        leadId: "lead-gamma",
        leadName: "Gamma",
        sectionTitle: "Infra",
        deadlineIso: "2026-04-19T15:00:00.000Z",
      },
    ];
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() => Promise.resolve([])),
      findDueEscalationRules: vi.fn(() => Promise.resolve([makeEscalationRule(lateLeads)])),
    };

    const service = new RemindersService(
      makeEscalationServiceRepo(),
      createNullLogger(),
      fakeQueue as unknown as ConstructorParameters<typeof RemindersService>[2],
    );
    const scheduler = new RemindersScheduler(
      service,
      fakeRepository,
      fakeOrganizationService,
      schedulerTestEnv,
    );

    // Tick #1 — same UTC day as escalation fireAt.
    await scheduler.runOnce(new Date("2026-04-19T17:30:00.000Z"));
    expect(queueAdds).toHaveLength(1);
    expect(queueAdds[0]?.data.kind).toBe("escalation");
    expect(queueAdds[0]?.data.recipientEmail).toBe("head@test.local");
    const lateLeadsInJob = queueAdds[0]?.data.lateLeads as {
      leadName: string;
      sectionUrl: string;
    }[];
    expect(lateLeadsInJob).toHaveLength(3);
    expect(lateLeadsInJob.map((l) => l.leadName)).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(lateLeadsInJob.map((l) => l.sectionUrl)).toEqual([
      `${schedulerTestEnv.APP_BASE_URL}/head/report/${reportId}?authorId=lead-alpha`,
      `${schedulerTestEnv.APP_BASE_URL}/head/report/${reportId}?authorId=lead-beta`,
      `${schedulerTestEnv.APP_BASE_URL}/head/report/${reportId}?authorId=lead-gamma`,
    ]);
    expect(queueAdds[0]?.data.dashboardUrl).toBe(`${schedulerTestEnv.APP_BASE_URL}/head/dashboard`);

    // Tick #2 — same UTC day. Idempotent — service deduplicates on
    // `${rule.id}:escalation:${cycleDate}:${head.email}`.
    await scheduler.runOnce(new Date("2026-04-19T18:30:00.000Z"));
    expect(queueAdds).toHaveLength(1);
  });

  it("escalation digest carries headName, cycleDate, reportPeriod", async () => {
    const lateLeads = [
      {
        leadId: "lead-alpha",
        leadName: "Alpha",
        sectionTitle: "Backend",
        deadlineIso: "2026-04-19T15:00:00.000Z",
      },
    ];
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() => Promise.resolve([])),
      findDueEscalationRules: vi.fn(() => Promise.resolve([makeEscalationRule(lateLeads)])),
    };
    const service = new RemindersService(
      makeEscalationServiceRepo(),
      createNullLogger(),
      fakeQueue as unknown as ConstructorParameters<typeof RemindersService>[2],
    );
    const scheduler = new RemindersScheduler(
      service,
      fakeRepository,
      fakeOrganizationService,
      schedulerTestEnv,
    );

    await scheduler.runOnce(new Date("2026-04-19T17:30:00.000Z"));

    const data = queueAdds[0]?.data ?? {};
    expect(data.headName).toBe("Department Head");
    expect(data.cycleDate).toBe("2026-04-19");
    expect(data.reportPeriod).toBe("2026-04-13 → 2026-04-19");
  });

  it("fans out one digest per group head, each carrying only its group's leads", async () => {
    const twoGroupRule: DueEscalationRule = {
      id: escalationRuleId,
      reportId,
      fireAt: escalationActiveRule.fireAt,
      reportPeriodLabel: "2026-04-13 → 2026-04-19",
      groups: [
        {
          head: { userId: "h1", email: "head-a@test.local", name: "Head A" },
          lateLeads: [
            {
              leadId: "lead-alpha",
              leadName: "Alpha",
              sectionTitle: "Backend",
              deadlineIso: "2026-04-19T15:00:00.000Z",
            },
          ],
        },
        {
          head: { userId: "h2", email: "head-b@test.local", name: "Head B" },
          lateLeads: [
            {
              leadId: "lead-beta",
              leadName: "Beta",
              sectionTitle: "Frontend",
              deadlineIso: "2026-04-19T15:00:00.000Z",
            },
          ],
        },
      ],
    };
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() => Promise.resolve([])),
      findDueEscalationRules: vi.fn(() => Promise.resolve([twoGroupRule])),
    };
    const service = new RemindersService(
      makeEscalationServiceRepo(),
      createNullLogger(),
      fakeQueue as unknown as ConstructorParameters<typeof RemindersService>[2],
    );
    const scheduler = new RemindersScheduler(
      service,
      fakeRepository,
      fakeOrganizationService,
      schedulerTestEnv,
    );

    await scheduler.runOnce(new Date("2026-04-19T17:30:00.000Z"));

    expect(queueAdds).toHaveLength(2);
    const byRecipient = new Map(queueAdds.map((q) => [q.data.recipientEmail, q.data]));
    const digestA = byRecipient.get("head-a@test.local");
    const digestB = byRecipient.get("head-b@test.local");
    expect(
      (digestA?.lateLeads as { leadName: string; sectionUrl: string }[]).map((l) => l.leadName),
    ).toEqual(["Alpha"]);
    expect(
      (digestB?.lateLeads as { leadName: string; sectionUrl: string }[]).map((l) => l.leadName),
    ).toEqual(["Beta"]);
    expect((digestA?.lateLeads as { sectionUrl: string }[])[0]?.sectionUrl).toBe(
      `${schedulerTestEnv.APP_BASE_URL}/head/report/${reportId}?authorId=lead-alpha`,
    );
  });
});

describe("RemindersScheduler — opt-out", () => {
  let queueAdds: { name: string; data: Record<string, unknown> }[];
  let fakeQueue: { enqueue: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    queueAdds = [];
    fakeQueue = {
      enqueue: vi.fn(
        // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
        (_executionId: string, data: Record<string, unknown>, delivery: { context: object }) => {
          queueAdds.push({ name: "send", data: { ...data, ...delivery.context } });
          return Promise.resolve();
        },
      ),
    };
  });

  it("lead with notificationOptOut=true SKIPS deadline reminder", async () => {
    const recipients = [
      {
        userId: "u1",
        email: "a@test.local",
        name: "Alpha",
        notificationOptOut: false,
      },
      {
        userId: "u2",
        email: "b@test.local",
        name: "Beta",
        notificationOptOut: true,
      },
    ];
    const due: DueDeadlineRule = {
      id: ruleId,
      reportId,
      fireAt: activeRule.fireAt,
      deadline: reportDeadline,
      reportPeriodLabel: "2026-04-13 → 2026-04-19",
      recipients,
    };
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() => Promise.resolve([due])),
      findDueEscalationRules: vi.fn(() => Promise.resolve([])),
    };
    const service = new RemindersService(
      createServiceRepo(),
      createNullLogger(),
      fakeQueue as unknown as ConstructorParameters<typeof RemindersService>[2],
    );
    const scheduler = new RemindersScheduler(
      service,
      fakeRepository,
      fakeOrganizationService,
      schedulerTestEnv,
    );

    await scheduler.runOnce(new Date("2026-04-19T16:00:00.000Z"));

    expect(queueAdds).toHaveLength(1);
    expect(queueAdds[0]?.data.recipientEmail).toBe("a@test.local");
  });

  it("escalation digest IGNORES head.notificationOptOut (heads always notified)", async () => {
    // The DueEscalationRule type does not even carry an opt-out flag for the
    // head — by design, escalation always bypasses opt-out. This test
    // verifies the dispatch path emits regardless.
    const due: DueEscalationRule = {
      id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      reportId,
      fireAt: new Date("2026-04-19T17:00:00.000Z"),
      reportPeriodLabel: "2026-04-13 → 2026-04-19",
      groups: [
        {
          head: {
            userId: "h1",
            email: "head@test.local",
            name: "Department Head",
          },
          lateLeads: [
            {
              leadId: "lead-alpha",
              leadName: "Alpha",
              sectionTitle: "Backend",
              deadlineIso: "2026-04-19T15:00:00.000Z",
            },
          ],
        },
      ],
    };
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() => Promise.resolve([])),
      findDueEscalationRules: vi.fn(() => Promise.resolve([due])),
    };
    const escalationActiveRule: AdminReminderRule = {
      id: due.id,
      reportId,
      kind: "escalation",
      fireAt: due.fireAt,
      timezone: "UTC",
      status: "active",
      version: 1,
      policyId: "99999999-9999-4999-8999-999999999999",
    };
    const escalationServiceRepo: RemindersRepository = {
      ...unusedRemindersRepositoryStubs(),
      getRule(rid) {
        return Promise.resolve(rid === due.id ? structuredClone(escalationActiveRule) : null);
      },
      findExecutionByDedupeKey() {
        return Promise.resolve(null);
      },
      insertExecutionOnConflict(execution) {
        return Promise.resolve({
          execution: structuredClone(execution),
          outcome: "created" as const,
        });
      },
      getExecution() {
        return Promise.resolve(null);
      },
      listExecutions() {
        return Promise.resolve([]);
      },
    };
    const service = new RemindersService(
      escalationServiceRepo,
      createNullLogger(),
      fakeQueue as unknown as ConstructorParameters<typeof RemindersService>[2],
    );
    const scheduler = new RemindersScheduler(
      service,
      fakeRepository,
      fakeOrganizationService,
      schedulerTestEnv,
    );

    await scheduler.runOnce(new Date("2026-04-19T17:30:00.000Z"));

    expect(queueAdds).toHaveLength(1);
    expect(queueAdds[0]?.data.kind).toBe("escalation");
  });
});
