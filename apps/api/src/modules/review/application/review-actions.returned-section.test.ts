// openspec: returned-section-email
import { setTimeout as delay } from "node:timers/promises";

import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger.js";
import { RemindersService } from "../../reminders/index.js";
import type { RemindersRepository } from "../../reminders/reminders-3/reminders.types.js";
import {
  fakeOrganizationService,
  schedulerTestEnv,
} from "../../reminders/tests/reminders-scheduler-harness.js";
import { unusedRemindersRepositoryStubs } from "../../reminders/tests/reminders-scope.repository-stub.js";
import { buildRepo, headA, SECTION } from "./review-actions.fixtures";
import { ReviewActionsService } from "./review-actions.service";

// The real notifier over a slow database and a queue that never answers.
function buildNotifierWithSilentQueue() {
  const written: string[] = [];
  const enqueue = vi.fn(() => new Promise<never>(() => undefined));
  const repository = {
    ...unusedRemindersRepositoryStubs(),
    getReturnedSectionEmailContext: vi.fn().mockResolvedValue({
      settingsEnabled: true,
      reportSectionId: SECTION,
      sectionStatus: "draft",
      reportId: "report-1",
      reportPeriod: "2026-04-13 → 2026-04-19",
      lead: { id: "lead-1", name: "Lead One", email: "lead@example.test", isActive: true },
      reviewerName: "Head Two",
      reviewerRole: "head",
    }),
    insertReturnedSectionEmailOnConflict: vi.fn<
      RemindersRepository["insertReturnedSectionEmailOnConflict"]
    >(async (candidate, queuePayload) => {
      await delay(0);
      written.push(candidate.id);
      const record = { ...candidate, queuePayload, sentAt: null, errorMessage: null };
      return { record: { ...record, status: "pending" }, outcome: "created" };
    }),
  };
  const notifier = new RemindersService(
    repository,
    createNullLogger(),
    { enqueue },
    undefined,
    fakeOrganizationService,
    schedulerTestEnv,
  );
  return { notifier, enqueue, isRowWritten: () => written.length === 1 };
}

describe("ReviewActionsService — returned-section email", () => {
  it("requests the returned-section email only after a changes_requested verdict commits", async () => {
    const { repo, postVerdict } = buildRepo();
    const order: string[] = [];
    postVerdict.mockImplementationOnce(() => {
      order.push("verdict");
      return Promise.resolve({ unsubmitted: true });
    });
    const requestReturnedSectionEmail = vi.fn(() => {
      order.push("email");
      return Promise.resolve();
    });
    const service = new ReviewActionsService(repo, { requestReturnedSectionEmail });

    await service.verdict(headA, {
      reportSectionId: SECTION,
      verdict: "changes_requested",
      version: 3,
      comment: "Add the missing risk owner.",
    });

    expect(order).toEqual(["verdict", "email"]);
    expect(requestReturnedSectionEmail).toHaveBeenCalledWith({
      reportSectionId: SECTION,
      reviewerId: headA.userId,
      sectionVersion: 3,
      reason: "Add the missing risk owner.",
    });
  });

  it("does not request the returned-section email for an approval", async () => {
    const { repo, postVerdict } = buildRepo();
    postVerdict.mockResolvedValueOnce({ unsubmitted: false });
    const requestReturnedSectionEmail = vi.fn().mockResolvedValue(undefined);
    const service = new ReviewActionsService(repo, { requestReturnedSectionEmail });

    await service.verdict(headA, {
      reportSectionId: SECTION,
      verdict: "approved",
      version: 3,
    });

    expect(requestReturnedSectionEmail).not.toHaveBeenCalled();
  });

  it("keeps the verdict successful and logs when the returned-section email fails", async () => {
    const { repo, postVerdict } = buildRepo();
    postVerdict.mockResolvedValueOnce({ unsubmitted: true });
    const requestReturnedSectionEmail = vi.fn().mockRejectedValue(new Error("queue is down"));
    const error = vi.fn();
    const service = new ReviewActionsService(repo, { requestReturnedSectionEmail }, { error });

    const result = await service.verdict(headA, {
      reportSectionId: SECTION,
      verdict: "changes_requested",
      version: 3,
      comment: "Please fix.",
    });

    expect(result.unsubmitted).toBe(true);
    await vi.waitFor(() => {
      expect(error).toHaveBeenCalledWith("returned section email notification failed", {
        reportSectionId: SECTION,
        error: "queue is down",
      });
    });
  });

  it("answers only after the outbox row is written, without waiting for the queue", async () => {
    const { repo, postVerdict } = buildRepo();
    postVerdict.mockResolvedValueOnce({ unsubmitted: true });
    const { notifier, enqueue, isRowWritten } = buildNotifierWithSilentQueue();
    const service = new ReviewActionsService(repo, notifier);

    const result = await service.verdict(headA, {
      reportSectionId: SECTION,
      verdict: "changes_requested",
      version: 3,
      comment: "Please fix.",
    });

    expect(result.unsubmitted).toBe(true);
    expect(isRowWritten()).toBe(true);
    expect(enqueue).toHaveBeenCalledOnce();
  });

  it("still requests the letter when a draft section is returned", async () => {
    const { repo, postVerdict } = buildRepo();
    postVerdict.mockResolvedValueOnce({ unsubmitted: false });
    const requestReturnedSectionEmail = vi.fn().mockResolvedValue(undefined);
    const service = new ReviewActionsService(repo, { requestReturnedSectionEmail });

    await service.verdict(headA, {
      reportSectionId: SECTION,
      verdict: "changes_requested",
      version: 3,
      comment: "Please fix.",
    });

    expect(requestReturnedSectionEmail).toHaveBeenCalledOnce();
  });
});
