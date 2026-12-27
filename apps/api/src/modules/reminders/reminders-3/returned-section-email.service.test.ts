import { describe, expect, it, vi } from "vitest";

import { NO_CORRELATION_ID } from "../../../lib/actor-sentinels.js";
import type { AppLogger } from "../../../lib/logger/logger";
import type { OrganizationService } from "../../organization/organization.service.js";
import { NOOP_REMINDERS_TELEMETRY } from "../reminders/reminders.ports.js";
import { RemindersService } from "../reminders-2/reminders.service.js";
import type { ReminderQueueJobData } from "../reminders-editable-report/reminders-queue-payload.js";
import { unusedRemindersRepositoryStubs } from "../tests/reminders-scope.repository-stub.js";
import type {
  ReminderReturnedSectionQueuePayload,
  RemindersRepository,
  ReturnedSectionEmailContext,
  ReturnedSectionEmailRecord,
} from "./reminders.types.js";
const SECTION = "11111111-1111-4111-8111-111111111111";
const REVIEWER = "22222222-2222-4222-8222-222222222222";
const REPORT = "33333333-3333-4333-8333-333333333333";
const REQUEST = {
  reportSectionId: SECTION,
  reviewerId: REVIEWER,
  sectionVersion: 3,
  reason: "Fix <owner> & note",
};
const CONTEXT: ReturnedSectionEmailContext = {
  settingsEnabled: true,
  reportSectionId: SECTION,
  sectionStatus: "draft",
  reportId: REPORT,
  reportPeriod: "2026-04-13 → 2026-04-19",
  lead: {
    id: "lead-1",
    name: "Lead One",
    email: " lead@example.test ",
    isActive: true,
    notificationOptOut: false,
  },
  reviewerName: "Head Two",
  reviewerRole: "head",
};
const PERSISTED_PAYLOAD: ReminderReturnedSectionQueuePayload = {
  contractVersion: 1,
  kind: "returnedSection",
  leadName: "Lead One",
  reviewerName: "Head Two",
  reportPeriod: "2026-04-13 → 2026-04-19",
  reason: REQUEST.reason,
  sectionUrl: "https://app.example.test/lead/report/33333333-3333-4333-8333-333333333333",
  organization: { shortName: "Demo", fullName: "Demo Department" },
  reviewerRole: "head",
};

function makeLogger() {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as AppLogger;
}

function makeQueue() {
  return { enqueue: vi.fn().mockResolvedValue(undefined) };
}

function makeOrganizationService() {
  return {
    getPublic: vi.fn().mockResolvedValue({ shortName: "Demo", fullName: "Demo Department" }),
  } as unknown as OrganizationService;
}

function makeRecord(
  overrides: Partial<ReturnedSectionEmailRecord> = {},
): ReturnedSectionEmailRecord {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    reportSectionId: SECTION,
    reviewerId: REVIEWER,
    sectionVersion: 3,
    recipientEmail: "lead@example.test",
    dedupeKey: `${SECTION}:returnedSection:3:${REVIEWER}`,
    status: "pending",
    sentAt: null,
    errorMessage: null,
    queuePayload: PERSISTED_PAYLOAD,
    ...overrides,
  };
}

function makeService(
  overrides: Partial<RemindersRepository>,
  { queue = makeQueue(), logger = makeLogger(), telemetry = NOOP_REMINDERS_TELEMETRY } = {},
) {
  const repo: RemindersRepository = {
    ...unusedRemindersRepositoryStubs(),
    getReturnedSectionEmailContext: vi.fn().mockResolvedValue(CONTEXT),
    ...overrides,
  };
  const service = new RemindersService(repo, logger, queue, telemetry, makeOrganizationService(), {
    APP_BASE_URL: "https://app.example.test/",
  });
  return { service, repo, queue, logger };
}

describe("RemindersService — returned-section email request", () => {
  it("records one outbox row and enqueues the returned-section payload on the shared queue", async () => {
    const record = makeRecord();
    const insert = vi.fn().mockResolvedValue({ record, outcome: "created" as const });
    const { service, queue } = makeService({
      insertReturnedSectionEmailOnConflict: insert,
    });

    await service.requestReturnedSectionEmail(REQUEST);

    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        reportSectionId: SECTION,
        reviewerId: REVIEWER,
        sectionVersion: 3,
        recipientEmail: "lead@example.test",
        dedupeKey: `${SECTION}:returnedSection:3:${REVIEWER}`,
      }),
      PERSISTED_PAYLOAD,
    );
    const job = queue.enqueue.mock.calls[0]?.[1] as ReminderQueueJobData | undefined;
    expect(job).toMatchObject({
      contractVersion: 1,
      executionId: record.id,
      recipientEmail: "lead@example.test",
      kind: "returnedSection",
      leadName: "Lead One",
      reviewerName: "Head Two",
      reportPeriod: "2026-04-13 → 2026-04-19",
      reason: REQUEST.reason,
      sectionUrl: PERSISTED_PAYLOAD.sectionUrl,
    });
  });

  it("does not create or enqueue a second row for a repeated return", async () => {
    const record = makeRecord();
    const insert = vi.fn().mockResolvedValue({ record, outcome: "deduplicated" as const });
    const { service, queue } = makeService({
      insertReturnedSectionEmailOnConflict: insert,
    });

    await service.requestReturnedSectionEmail(REQUEST);

    expect(insert).toHaveBeenCalledOnce();
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it("replaces the failed job when a repeated return revives the letter", async () => {
    const record = makeRecord();
    const { service, queue } = makeService({
      insertReturnedSectionEmailOnConflict: vi
        .fn()
        .mockResolvedValue({ record, outcome: "revived" as const }),
    });

    await service.requestReturnedSectionEmail(REQUEST);

    expect(queue.enqueue).toHaveBeenCalledExactlyOnceWith(
      record.id,
      expect.objectContaining({ executionId: record.id, reason: REQUEST.reason }),
      { context: {}, replaceTerminal: true },
    );
  });

  it.each([
    ["setting disabled", { settingsEnabled: false }],
    ["section already submitted", { sectionStatus: "submitted" }],
    ["reviewer is the lead", { lead: { ...CONTEXT.lead, id: REVIEWER } }],
    ["lead is deactivated", { lead: { ...CONTEXT.lead, isActive: false } }],
    ["lead opted out of notifications", { lead: { ...CONTEXT.lead, notificationOptOut: true } }],
    ["lead has no address", { lead: { ...CONTEXT.lead, email: "   " } }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("skips when %s", async (_label, contextOverride) => {
    const insert = vi.fn();
    const { service, queue } = makeService({
      getReturnedSectionEmailContext: vi.fn().mockResolvedValue({ ...CONTEXT, ...contextOverride }),
      insertReturnedSectionEmailOnConflict: insert,
    });

    await service.requestReturnedSectionEmail(REQUEST);

    expect(insert).not.toHaveBeenCalled();
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it("logs a queue failure and leaves the pending row for the reaper", async () => {
    const record = makeRecord();
    const queue = { enqueue: vi.fn().mockRejectedValue(new Error("redis down")) };
    const { service, logger } = makeService(
      {
        insertReturnedSectionEmailOnConflict: vi
          .fn()
          .mockResolvedValue({ record, outcome: "created" as const }),
      },
      { queue },
    );

    await expect(service.requestReturnedSectionEmail(REQUEST)).resolves.toBeUndefined();
    await vi.waitFor(() => {
      expect(logger.error).toHaveBeenCalledWith("failed to enqueue returned section email job", {
        executionId: record.id,
        error: "redis down",
      });
    });
  });
});

describe("RemindersService — returned-section email action log", () => {
  it("does not journal the letter success while the letter is only queued", async () => {
    const recordAction = vi.fn().mockResolvedValue(undefined);
    const { service } = makeService({
      insertReturnedSectionEmailOnConflict: vi
        .fn()
        .mockResolvedValue({ record: makeRecord(), outcome: "created" as const }),
      recordReturnedSectionEmailAction: recordAction,
    });

    await service.requestReturnedSectionEmail(REQUEST);

    expect(recordAction).not.toHaveBeenCalled();
  });

  it("keeps the request correlation and journals only the winning send", async () => {
    const recordAction = vi.fn().mockResolvedValue(undefined);
    const { service } = makeService(
      {
        markReturnedSectionEmailSent: vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false),
        recordReturnedSectionEmailAction: recordAction,
      },
      {
        telemetry: {
          ...NOOP_REMINDERS_TELEMETRY,
          captureJobContext: () => ({ correlationId: "request-1" }),
        },
      },
    );

    await service.markReturnedSectionEmailSent("row-1");
    await expect(service.markReturnedSectionEmailSent("row-1")).rejects.toThrow(
      "not claimed for sending",
    );
    expect(recordAction).toHaveBeenCalledExactlyOnceWith("row-1", "request-1");
  });

  it("does not journal a skipped claim or a failed delivery", async () => {
    const recordAction = vi.fn().mockResolvedValue(undefined);
    const { service } = makeService({
      claimReturnedSectionEmailForSending: vi.fn().mockResolvedValue(null),
      markReturnedSectionEmailFailed: vi.fn().mockResolvedValue(undefined),
      recordReturnedSectionEmailAction: recordAction,
    });

    await expect(service.claimReturnedSectionEmailForSending("skipped")).resolves.toBeNull();
    await service.markReturnedSectionEmailFailed("failed", "SMTP down");
    expect(recordAction).not.toHaveBeenCalled();
  });

  it("journals the success without a request context under the shared sentinel", async () => {
    const recordAction = vi.fn().mockResolvedValue(undefined);
    const { service } = makeService({
      markReturnedSectionEmailSent: vi.fn().mockResolvedValue(true),
      recordReturnedSectionEmailAction: recordAction,
    });

    await service.markReturnedSectionEmailSent("row-1");

    expect(recordAction).toHaveBeenCalledExactlyOnceWith("row-1", NO_CORRELATION_ID);
  });

  it("warns with the id of the sent letter and keeps the send successful when the journal write fails", async () => {
    const { service, logger } = makeService({
      markReturnedSectionEmailSent: vi.fn().mockResolvedValue(true),
      recordReturnedSectionEmailAction: vi.fn().mockRejectedValue(new Error("log is read-only")),
    });

    await expect(service.markReturnedSectionEmailSent("row-1")).resolves.toBeUndefined();

    expect(logger.warn).toHaveBeenCalledWith("failed to record returned section email action", {
      executionId: "row-1",
      error: "log is read-only",
    });
  });

  it("journals nothing when the row is not claimed for sending", async () => {
    const recordAction = vi.fn().mockResolvedValue(undefined);
    const { service } = makeService({
      markReturnedSectionEmailSent: vi.fn().mockResolvedValue(false),
      recordReturnedSectionEmailAction: recordAction,
    });

    await expect(service.markReturnedSectionEmailSent("row-1")).rejects.toThrow(
      "is not claimed for sending",
    );

    expect(recordAction).not.toHaveBeenCalled();
  });
});

describe("RemindersService — returned-section email lifecycle", () => {
  it("claims and returns the durable returned-section job data", async () => {
    const claim = vi
      .fn()
      .mockResolvedValue({ recipientEmail: "lead@example.test", queuePayload: PERSISTED_PAYLOAD });
    const { service } = makeService({
      claimReturnedSectionEmailForSending: claim,
    });

    const job = await service.claimReturnedSectionEmailForSending("row-1");

    expect(claim).toHaveBeenCalledWith("row-1");
    expect(job).toMatchObject({
      executionId: "row-1",
      recipientEmail: "lead@example.test",
      kind: "returnedSection",
      reason: REQUEST.reason,
    });
  });

  it("delegates sent, failed and released outcomes to the repository", async () => {
    const markSent = vi.fn().mockResolvedValue(true);
    const markFailed = vi.fn().mockResolvedValue(undefined);
    const release = vi.fn().mockResolvedValue(undefined);
    const { service } = makeService({
      markReturnedSectionEmailSent: markSent,
      markReturnedSectionEmailFailed: markFailed,
      releaseReturnedSectionEmailClaim: release,
    });

    await service.markReturnedSectionEmailSent("row-1");
    await service.markReturnedSectionEmailFailed("row-1", "smtp down");
    await service.releaseReturnedSectionEmailClaim("row-1");

    expect(markSent).toHaveBeenCalledWith("row-1", expect.any(Date));
    expect(markFailed).toHaveBeenCalledWith("row-1", "smtp down");
    expect(release).toHaveBeenCalledWith("row-1");
  });

  it("re-enqueues a stuck returned-section row with terminal replacement", async () => {
    const record = makeRecord();
    const { service, queue } = makeService({});

    await service.reEnqueueStuckReturnedSectionEmail(record);

    expect(queue.enqueue).toHaveBeenCalledWith(
      record.id,
      expect.objectContaining({ kind: "returnedSection", executionId: record.id }),
      { context: {}, replaceTerminal: true },
    );
  });
});
