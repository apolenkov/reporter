import { beforeEach, describe, expect, it, vi } from "vitest";

import { type AppLogger } from "../../../lib/logger/logger.js";

// Keep the real module surface so adding another Nest import cannot turn it
// into undefined; only the decorator needs to be inert for this unit.
vi.mock("@nestjs/common", async (importActual) => ({
  ...(await importActual<typeof import("@nestjs/common")>()),
  Injectable: () => (target: unknown) => target,
}));

// Mock bullmq Worker so no Redis connection is attempted
vi.mock("bullmq", () => ({
  Worker: class {
    on() {
      /* intentionally empty: no-op event handler stub, prevents Redis connection in tests */
    }
    close() {
      return Promise.resolve();
    }
  },
}));

// Mock services (and their transitive @weeklyreport/shared dependency)
vi.mock("../../../modules/reminders/index.js", () => ({
  parseReminderQueueJobData: (data: unknown) => {
    if (
      typeof data !== "object" ||
      data === null ||
      !("contractVersion" in data) ||
      data.contractVersion !== 1 ||
      !("kind" in data) ||
      (data.kind !== "deadline" && data.kind !== "escalation")
    ) {
      throw new Error("Unsupported email reminder payload kind.");
    }
    return data;
  },
  RemindersService: class {
    markReminderSent = vi.fn();
  },
}));

// SnapshotAdminService is a required constructor dependency. Mocking its module
// keeps this processor unit isolated from Prisma and Nest DI.
vi.mock("../../../modules/admin/index.js", () => ({
  SnapshotAdminService: class {
    getSettings = vi.fn();
  },
}));

// The deadline/escalation dispatch branches call renderEmail (HTML
// string templates); mocking it keeps these tests focused on the processor's
// dispatch wiring rather than template output.
vi.mock("../../../modules/email/index.js", () => ({
  renderEmail: vi.fn(),
}));

import { renderEmail } from "../../../modules/email/index.js";
import type { EmailPort } from "../../email/email.service.js";
import {
  createMockJob,
  deadlineJobData,
  defaultJobData,
  EmailReminderProcessor,
  type FailureTestSeam,
  type ProcessorTestSeam,
  renderedEmailFixture,
  type SpyLogger,
  STUB_ENV,
} from "../email-reminder.processor.fixtures.js";
import { type EmailReminderJobData } from "./email-reminder.processor.js";

function createMockEmailService() {
  return {
    sendMail: vi.fn<EmailPort["sendMail"]>().mockResolvedValue(undefined),
    sendMailMultipart: vi.fn<EmailPort["sendMailMultipart"]>().mockResolvedValue(undefined),
  };
}

function createMockSnapshotAdminService(notificationFromEmail: string | null = null) {
  return {
    getSettings: vi.fn().mockResolvedValue({
      notificationFromEmail,
      defaultTimezone: "Europe/Moscow",
    }),
  };
}

function makeSpyLogger(): SpyLogger {
  const logger: SpyLogger = {
    debug: vi.fn<(message: string, context?: Record<string, unknown>) => void>(),
    info: vi.fn<(message: string, context?: Record<string, unknown>) => void>(),
    warn: vi.fn<(message: string, context?: Record<string, unknown>) => void>(),
    error: vi.fn<(message: string, context?: Record<string, unknown>) => void>(),
    child: () => logger,
  };
  return logger;
}

function createMockRemindersService(durableData: EmailReminderJobData = defaultJobData) {
  return {
    claimExecutionForSending: vi.fn().mockResolvedValue(durableData),
    markReminderSent: vi.fn().mockResolvedValue(undefined),
    markReminderFailed: vi.fn().mockResolvedValue(undefined),
    releaseExecutionClaim: vi.fn().mockResolvedValue(undefined),
  };
}

describe("EmailReminderProcessor.processJob", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(renderEmail).mockResolvedValue(renderedEmailFixture);
  });

  it("renders the durable DB payload when an old failed job is retried after manual revival", async () => {
    const staleJobA: EmailReminderJobData = {
      ...deadlineJobData,
      recipientEmail: "old-recipient@example.test",
      leadName: "Old Lead",
      reportPeriod: "Old period",
      deadlineIso: "2026-04-14T18:00:00.000Z",
    };
    const durablePayloadB: EmailReminderJobData = {
      ...deadlineJobData,
      recipientEmail: "current-recipient@example.test",
      leadName: "Current Lead",
      reportPeriod: "Current period",
      deadlineIso: "2026-04-21T18:00:00.000Z",
    };
    const mockReminders = createMockRemindersService(durablePayloadB);
    const mockEmail = createMockEmailService();
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });

    await (processor as unknown as ProcessorTestSeam).processJob(createMockJob(staleJobA));

    expect(renderEmail).toHaveBeenCalledWith(
      {
        kind: "deadline",
        props: {
          leadName: durablePayloadB.leadName,
          reportPeriod: durablePayloadB.reportPeriod,
          deadlineIso: durablePayloadB.deadlineIso,
          sectionUrl: durablePayloadB.sectionUrl,
          organization: durablePayloadB.organization,
        },
      },
      { locale: "ru", timeZone: "Europe/Moscow" },
    );
    expect(mockEmail.sendMailMultipart).toHaveBeenCalledWith(
      durablePayloadB.recipientEmail,
      {
        subject: renderedEmailFixture.subject,
        html: renderedEmailFixture.html,
        text: renderedEmailFixture.text,
      },
      null,
    );
    expect(mockEmail.sendMailMultipart.mock.calls.map(([recipient]) => recipient)).not.toContain(
      staleJobA.recipientEmail,
    );
  });
});

describe("EmailReminderProcessor.onJobFailed — traceparent validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function makeProcessorWithLogger(logger: AppLogger) {
    const mockReminders = createMockRemindersService();
    const mockEmail = createMockEmailService();
    return new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
      logger,
    });
  }

  it("warns loudly when a failed job carries a malformed traceparent", () => {
    const logger = makeSpyLogger();
    const processor = makeProcessorWithLogger(logger);

    (processor as unknown as FailureTestSeam).onJobFailed(
      createMockJob({ ...defaultJobData, traceparent: "00-abc-123-01" }),
      new Error("SMTP down"),
    );

    expect(logger.warn).toHaveBeenCalledWith(
      "email-reminder job failed with malformed traceparent",
      expect.objectContaining({ traceparent: "00-abc-123-01" }),
    );
    expect(logger.error).toHaveBeenCalledWith(
      "email-reminder job failed",
      expect.not.objectContaining({ traceId: "abc" }),
    );
  });

  it("does not warn about the traceparent when the carrier is valid", () => {
    const logger = makeSpyLogger();
    const processor = makeProcessorWithLogger(logger);
    const validTraceparent = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";

    (processor as unknown as FailureTestSeam).onJobFailed(
      createMockJob({ ...defaultJobData, traceparent: validTraceparent }),
      new Error("SMTP down"),
    );

    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      "email-reminder job failed",
      expect.objectContaining({
        traceId: "0af7651916cd43dd8448eb211c80319c",
      }),
    );
  });
});
