import type { AdminReminderExecution } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined.js";
import type { RemindersPrismaRepository } from "../reminders-2/reminders.prisma-repository";
import type { RemindersService } from "../reminders-2/reminders.service";
import { RemindersReaperScheduler } from "./reminders-reaper.scheduler";

function makeExecution(
  id: string,
  status: AdminReminderExecution["status"],
): AdminReminderExecution {
  return {
    id,
    ruleId: "11111111-1111-4111-8111-111111111111",
    reportId: "22222222-2222-4222-8222-222222222222",
    dedupeKey: `key-${id}`,
    status,
    scheduledFor: new Date("2026-04-11T09:00:00.000Z"),
    sentAt: null,
    recipientEmail: `${id}@test.local`,
    errorMessage: null,
  };
}

describe("RemindersReaperScheduler", () => {
  it("re-enqueues every stuck queued execution the lister returns", async () => {
    const stuck = [makeExecution("a", "queued"), makeExecution("b", "queued")];
    const repository = {
      listStuckQueuedExecutions: vi.fn(() => Promise.resolve(stuck)),
      listStuckQueuedReturnedSectionEmails: vi.fn(() => Promise.resolve([])),
    } as unknown as RemindersPrismaRepository;
    const reEnqueued: string[] = [];
    const service = {
      reEnqueueStuckExecution: vi.fn((e: AdminReminderExecution) => {
        reEnqueued.push(e.id);
        return Promise.resolve();
      }),
      reconcileStuckSendingExecutions: vi.fn(() => Promise.resolve(0)),
      reEnqueueStuckReturnedSectionEmail: vi.fn(() => Promise.resolve()),
      reconcileStuckSendingReturnedSectionEmails: vi.fn(() => Promise.resolve(0)),
    } as unknown as RemindersService;
    const reaper = new RemindersReaperScheduler(service, repository);

    await reaper.runOnce(new Date("2026-04-11T12:00:00.000Z"));

    expect(reEnqueued).toEqual(["a", "b"]);
  });

  it("isolates a re-enqueue failure so the remaining executions still run", async () => {
    const stuck = [
      makeExecution("ok1", "queued"),
      makeExecution("boom", "queued"),
      makeExecution("ok2", "queued"),
    ];
    const repository = {
      listStuckQueuedExecutions: vi.fn(() => Promise.resolve(stuck)),
      listStuckQueuedReturnedSectionEmails: vi.fn(() => Promise.resolve([])),
    } as unknown as RemindersPrismaRepository;
    const attempted: string[] = [];
    const service = {
      reEnqueueStuckExecution: vi.fn((e: AdminReminderExecution) => {
        attempted.push(e.id);
        return e.id === "boom"
          ? Promise.reject(new Error("re-enqueue exploded"))
          : Promise.resolve();
      }),
      reconcileStuckSendingExecutions: vi.fn(() => Promise.resolve(0)),
      reEnqueueStuckReturnedSectionEmail: vi.fn(() => Promise.resolve()),
      reconcileStuckSendingReturnedSectionEmails: vi.fn(() => Promise.resolve(0)),
    } as unknown as RemindersService;
    const reaper = new RemindersReaperScheduler(service, repository);

    await reaper.runOnce(new Date("2026-04-11T12:00:00.000Z"));

    expect(attempted).toEqual(["ok1", "boom", "ok2"]);
  });

  it("queries executions older than the stuck timeout", async () => {
    const lister = vi.fn<(olderThan: Date) => Promise<AdminReminderExecution[]>>(() =>
      Promise.resolve([] as AdminReminderExecution[]),
    );
    const repository = {
      listStuckQueuedExecutions: lister,
      listStuckQueuedReturnedSectionEmails: vi.fn(() => Promise.resolve([])),
    } as unknown as RemindersPrismaRepository;
    const service = {
      reEnqueueStuckExecution: vi.fn(() => Promise.resolve()),
      reconcileStuckSendingExecutions: vi.fn(() => Promise.resolve(0)),
      reEnqueueStuckReturnedSectionEmail: vi.fn(() => Promise.resolve()),
      reconcileStuckSendingReturnedSectionEmails: vi.fn(() => Promise.resolve(0)),
    } as unknown as RemindersService;
    const reaper = new RemindersReaperScheduler(service, repository);

    const now = new Date("2026-04-11T12:00:00.000Z");
    await reaper.runOnce(now);

    // The cutoff is strictly in the past — a just-created queued row is safe.
    const cutoff = expectDefined(lister.mock.calls[0])[0];
    expect(cutoff.getTime()).toBeLessThan(now.getTime());
  });

  it("reconciles sending rows older than the stuck-sending timeout", async () => {
    const repository = {
      listStuckQueuedExecutions: vi.fn(() => Promise.resolve([])),
      listStuckQueuedReturnedSectionEmails: vi.fn(() => Promise.resolve([])),
    } as unknown as RemindersPrismaRepository;
    const reconcile = vi.fn<(olderThan: Date) => Promise<number>>(() => Promise.resolve(2));
    const service = {
      reEnqueueStuckExecution: vi.fn(() => Promise.resolve()),
      reconcileStuckSendingExecutions: reconcile,
      reEnqueueStuckReturnedSectionEmail: vi.fn(() => Promise.resolve()),
      reconcileStuckSendingReturnedSectionEmails: vi.fn(() => Promise.resolve(0)),
    } as unknown as RemindersService;
    const reaper = new RemindersReaperScheduler(service, repository);

    const now = new Date("2026-04-11T12:00:00.000Z");
    await reaper.runOnce(now);

    expect(reconcile).toHaveBeenCalledTimes(1);
    // The sending cutoff is strictly in the past — an in-flight send is safe.
    const cutoff = expectDefined(reconcile.mock.calls[0])[0];
    expect(cutoff.getTime()).toBeLessThan(now.getTime());
  });

  it("re-enqueues stuck returned-section emails and keeps one failure isolated", async () => {
    const records = [{ id: "rs-ok" }, { id: "rs-boom" }];
    const repository = {
      listStuckQueuedExecutions: vi.fn(() => Promise.resolve([])),
      listStuckQueuedReturnedSectionEmails: vi.fn(() => Promise.resolve(records)),
    } as unknown as RemindersPrismaRepository;
    const attempted: string[] = [];
    const service = {
      reEnqueueStuckExecution: vi.fn(() => Promise.resolve()),
      reconcileStuckSendingExecutions: vi.fn(() => Promise.resolve(0)),
      reEnqueueStuckReturnedSectionEmail: vi.fn((record: { id: string }) => {
        attempted.push(record.id);
        return record.id === "rs-ok"
          ? Promise.resolve()
          : Promise.reject(new Error("returned re-enqueue exploded"));
      }),
      reconcileStuckSendingReturnedSectionEmails: vi.fn(() => Promise.resolve(1)),
    } as unknown as RemindersService;
    const reaper = new RemindersReaperScheduler(service, repository);

    await reaper.runOnce(new Date("2026-04-11T12:00:00.000Z"));

    expect(attempted).toEqual(["rs-ok", "rs-boom"]);
    expect(service.reconcileStuckSendingReturnedSectionEmails).toHaveBeenCalledOnce();
  });
});
