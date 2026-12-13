import type { AdminReminderExecution } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../lib/logger";
import {
  activeRule,
  createServiceRepo,
  dueRuleFromRecipients,
  fakeOrganizationService,
  reportDeadline,
  reportId,
  ruleId,
  schedulerTestEnv,
} from "./__tests__/reminders-scheduler-harness.js";
import { RemindersScheduler } from "./reminders.scheduler";
import { RemindersService } from "./reminders.service";
import type { DueDeadlineRule } from "./reminders.types";

describe("RemindersScheduler — deadline reminder dispatch", () => {
  let queueAdds: { name: string; data: Record<string, unknown> }[];
  let fakeQueue: { enqueue: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    queueAdds = [];
    fakeQueue = {
      enqueue: vi.fn(
        (
          _executionId: string,
          data: Record<string, unknown>,
          context: Record<string, unknown>,
        ) => {
          queueAdds.push({ name: "send", data: { ...data, ...context } });
          return Promise.resolve();
        },
      ),
    };
  });

  it("one lead gets one email per non-24h policy cycle (repeated tick is idempotent)", async () => {
    const recipients = [
      { userId: "u1", email: "lead@test.local", name: "Lead Alpha" },
    ];
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() =>
        Promise.resolve([dueRuleFromRecipients(recipients)]),
      ),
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

    // Tick #1 is after fireAt but well before the independent report deadline.
    await scheduler.runOnce(new Date("2026-04-19T16:00:00.000Z"));
    expect(queueAdds).toHaveLength(1);
    expect(queueAdds[0]?.data.kind).toBe("deadline");
    expect(queueAdds[0]?.data.recipientEmail).toBe("lead@test.local");

    // Tick #2 at 17:00 UTC — same UTC day. Idempotent — service deduplicates
    // on the same `${rule.id}:deadline:${cycleDate}:${email}` key.
    await scheduler.runOnce(new Date("2026-04-19T17:00:00.000Z"));
    expect(queueAdds).toHaveLength(1); // STILL one — second tick was a no-op
  });

  it("the next automatic tick never revives a terminal failed execution", async () => {
    const recipient = {
      userId: "u1",
      email: "lead@test.local",
      name: "Lead Alpha",
    };
    const failed: AdminReminderExecution = {
      id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      ruleId,
      reportId,
      dedupeKey: `${ruleId}:deadline:2026-04-19:${recipient.email}`,
      status: "failed",
      scheduledFor: activeRule.fireAt,
      sentAt: null,
      recipientEmail: recipient.email,
      errorMessage: "SMTP refused",
    };
    const recordExecution = vi.fn().mockResolvedValue({
      execution: failed,
      outcome: "deduplicated" as const,
    });
    const service = new RemindersService(
      createServiceRepo({
        insertExecutionOnConflict: recordExecution,
      }),
      createNullLogger(),
      fakeQueue as unknown as ConstructorParameters<typeof RemindersService>[2],
    );
    const scheduler = new RemindersScheduler(
      service,
      {
        findDueDeadlineRules: vi.fn(() =>
          Promise.resolve([dueRuleFromRecipients([recipient])]),
        ),
        findDueEscalationRules: vi.fn(() => Promise.resolve([])),
      },
      fakeOrganizationService,
      schedulerTestEnv,
    );

    await scheduler.runOnce(new Date("2026-04-19T17:00:00.000Z"));

    expect(recordExecution).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      false,
    );
    expect(queueAdds).toHaveLength(0);
  });

  it("no lead with draft section → zero emails", async () => {
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() => Promise.resolve([])),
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

    expect(queueAdds).toHaveLength(0);
  });

  it("multiple leads in the same cycle → one email per lead", async () => {
    const recipients = [
      { userId: "u1", email: "a@test.local", name: "Alpha" },
      { userId: "u2", email: "b@test.local", name: "Beta" },
    ];
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() =>
        Promise.resolve([dueRuleFromRecipients(recipients)]),
      ),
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

    expect(queueAdds).toHaveLength(2);
    const emails = queueAdds.map((q) => q.data.recipientEmail);
    expect(emails).toContain("a@test.local");
    expect(emails).toContain("b@test.local");
  });

  it('queue payload carries the rich kind="deadline" shape (leadName, reportPeriod, sectionUrl)', async () => {
    const recipients = [
      { userId: "u1", email: "lead@test.local", name: "Lead Alpha" },
    ];
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() =>
        Promise.resolve([dueRuleFromRecipients(recipients)]),
      ),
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

    const data = queueAdds[0]?.data ?? {};
    expect(data.kind).toBe("deadline");
    expect(data.leadName).toBe("Lead Alpha");
    expect(data.reportPeriod).toBe("2026-04-13 → 2026-04-19");
    expect(data.deadlineIso).toBe(reportDeadline.toISOString());
    expect(data.deadlineIso).not.toBe(activeRule.fireAt.toISOString());
    expect(data.sectionUrl).toBe(
      `${schedulerTestEnv.APP_BASE_URL}/lead/report/${reportId}`,
    );
  });

  it("builds sectionUrl from the injected APP_BASE_URL, not raw process.env", async () => {
    const originalBaseUrl = process.env.APP_BASE_URL;
    process.env.APP_BASE_URL = "https://env-would-win.example";
    try {
      const recipients = [
        { userId: "u1", email: "lead@test.local", name: "Lead Alpha" },
      ];
      const fakeRepository = {
        findDueDeadlineRules: vi.fn(() =>
          Promise.resolve([dueRuleFromRecipients(recipients)]),
        ),
        findDueEscalationRules: vi.fn(() => Promise.resolve([])),
      };
      const service = new RemindersService(
        createServiceRepo(),
        createNullLogger(),
        fakeQueue as unknown as ConstructorParameters<
          typeof RemindersService
        >[2],
      );
      const scheduler = new RemindersScheduler(
        service,
        fakeRepository,
        fakeOrganizationService,
        schedulerTestEnv,
      );

      await scheduler.runOnce(new Date("2026-04-19T16:00:00.000Z"));

      const data = queueAdds[0]?.data ?? {};
      expect(String(data.sectionUrl)).toContain(schedulerTestEnv.APP_BASE_URL);
    } finally {
      if (originalBaseUrl === undefined) {
        delete process.env.APP_BASE_URL;
      } else {
        process.env.APP_BASE_URL = originalBaseUrl;
      }
    }
  });

  it("two cycles: same lead in cycle N and N+1 receives two distinct emails", async () => {
    const recipients = [
      { userId: "u1", email: "lead@test.local", name: "Lead Alpha" },
    ];
    // Cycle N — fireAt 2026-04-19.
    const ruleN: DueDeadlineRule = dueRuleFromRecipients(recipients);
    // Cycle N+1 — different rule id and fireAt 2026-04-26 (a week later).
    const ruleNplus1: DueDeadlineRule = {
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      reportId,
      fireAt: new Date("2026-04-26T15:00:00.000Z"),
      deadline: new Date("2026-04-28T09:00:00.000Z"),
      reportPeriodLabel: "2026-04-20 → 2026-04-26",
      recipients: recipients.map((r) => ({ ...r, notificationOptOut: false })),
    };

    let returnNplus1 = false;
    const fakeRepository = {
      findDueDeadlineRules: vi.fn(() =>
        Promise.resolve(returnNplus1 ? [ruleNplus1] : [ruleN]),
      ),
      findDueEscalationRules: vi.fn(() => Promise.resolve([])),
    };

    const serviceRepo = createServiceRepo({
      getRule: (rid: string) =>
        Promise.resolve(
          rid === ruleNplus1.id
            ? {
                ...activeRule,
                id: ruleNplus1.id,
                fireAt: ruleNplus1.fireAt,
              }
            : rid === activeRule.id
              ? structuredClone(activeRule)
              : null,
        ),
    });

    const service = new RemindersService(
      serviceRepo,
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

    returnNplus1 = true;
    await scheduler.runOnce(new Date("2026-04-26T16:00:00.000Z"));
    expect(queueAdds).toHaveLength(2);
  });
});
