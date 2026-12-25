import { beforeEach, describe, expect, it, vi } from "vitest";

import { UNKNOWN_ERROR_MESSAGE } from "../../../lib/dev-auth-fence/error-message.js";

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
  escalationJobData,
  type ProcessorTestSeam,
  renderedEmailFixture,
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

  it("sends email with correct recipient and subject containing period", async () => {
    const mockReminders = createMockRemindersService();
    const mockEmail = createMockEmailService();
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });
    const job = createMockJob(defaultJobData);

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    // A null setting delegates the final From-address choice to EmailService.
    expect(mockEmail.sendMailMultipart).toHaveBeenCalledWith(
      "lead@example.test",
      renderedEmailFixture,
      null,
    );
  });

  // When the settings service exposes a non-null notificationFromEmail,
  // the processor must forward that value to EmailService verbatim so
  // corporate SMTP relays see the configured From header.
  it("forwards AppSettings.notificationFromEmail as the From override", async () => {
    const mockReminders = createMockRemindersService();
    const mockEmail = createMockEmailService();
    const mockAdmin = createMockSnapshotAdminService("alerts@corp.example.com");
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: mockAdmin as never,
    });
    const job = createMockJob(defaultJobData);

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(mockAdmin.getSettings).toHaveBeenCalledTimes(1);
    expect(mockEmail.sendMailMultipart).toHaveBeenCalledWith(
      "lead@example.test",
      renderedEmailFixture,
      "alerts@corp.example.com",
    );
  });

  // Null notificationFromEmail is a valid admin choice (means "use env
  // default"). The processor passes null through — EmailService then
  // falls back to SMTP_FROM in its own resolution.
  it("passes through null notificationFromEmail unchanged (env fallback at EmailService boundary)", async () => {
    const mockReminders = createMockRemindersService();
    const mockEmail = createMockEmailService();
    const mockAdmin = createMockSnapshotAdminService(null);
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: mockAdmin as never,
    });
    const job = createMockJob(defaultJobData);

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(mockEmail.sendMailMultipart).toHaveBeenCalledWith(
      "lead@example.test",
      renderedEmailFixture,
      null,
    );
  });

  it("marks reminder as sent after email succeeds", async () => {
    const mockReminders = createMockRemindersService();
    const mockEmail = createMockEmailService();
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });
    const job = createMockJob(defaultJobData);

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(mockReminders.markReminderSent).toHaveBeenCalledWith("exec-1");
  });

  it("does not mark sent if sendMail throws, and records a failed terminal state on the final attempt", async () => {
    const mockReminders = createMockRemindersService();
    const mockEmail = createMockEmailService();
    mockEmail.sendMailMultipart.mockRejectedValue(new Error("SMTP connection refused"));

    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });
    // processJob's catch runs before BullMQ's moveToFailed increments
    // attemptsMade, so on the true final (3rd of 3) attempt the counter
    // still reads 2 — the +1 in the processor makes that terminal.
    const job = createMockJob(defaultJobData, 2, 3);

    await expect((processor as unknown as ProcessorTestSeam).processJob(job)).rejects.toThrow(
      "SMTP connection refused",
    );

    expect(mockReminders.markReminderSent).not.toHaveBeenCalled();
    expect(mockReminders.markReminderFailed).toHaveBeenCalledWith(
      "exec-1",
      "SMTP connection refused",
    );
    expect(mockReminders.releaseExecutionClaim).not.toHaveBeenCalled();
  });

  it.each([
    ["empty", new Error("")],
    ["whitespace-only", new Error(" \t ")],
    ["unstringifiable", Object.create(null) as object],
  ] as const)(
    "uses a deterministic non-empty failure for a %s terminal SMTP error",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    async (_label, smtpError) => {
      const mockReminders = createMockRemindersService();
      const mockEmail = createMockEmailService();
      mockEmail.sendMailMultipart.mockRejectedValue(smtpError);
      const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
        env: STUB_ENV,
        snapshot: createMockSnapshotAdminService() as never,
      });

      await expect(
        (processor as unknown as ProcessorTestSeam).processJob(createMockJob(defaultJobData, 2, 3)),
      ).rejects.toMatchObject({ message: UNKNOWN_ERROR_MESSAGE });
      expect(mockReminders.markReminderFailed).toHaveBeenCalledWith(
        "exec-1",
        UNKNOWN_ERROR_MESSAGE,
      );
      expect(mockReminders.releaseExecutionClaim).not.toHaveBeenCalled();
    },
  );

  // A non-terminal failure must release the claim (not mark failed) so the next
  // BullMQ attempt can re-claim. In processJob's catch the counter is
  // pre-increment; any value below `attempts` is non-terminal.
  it.each([
    ["SMTP", new Error("SMTP connection refused"), "SMTP connection refused"],
    ["unstringifiable", Object.create(null) as object, UNKNOWN_ERROR_MESSAGE],
  ])(
    "releases the claim when a non-final attempt has a %s dispatch failure",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    async (_label, smtpError, message) => {
      const mockReminders = createMockRemindersService();
      const mockEmail = createMockEmailService();
      mockEmail.sendMailMultipart.mockRejectedValue(smtpError);

      const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
        env: STUB_ENV,
        snapshot: createMockSnapshotAdminService() as never,
      });
      const job = createMockJob(defaultJobData, 1, 3);

      await expect(
        (processor as unknown as ProcessorTestSeam).processJob(job),
      ).rejects.toMatchObject({ message });

      expect(mockReminders.releaseExecutionClaim).toHaveBeenCalledWith("exec-1");
      expect(mockReminders.markReminderFailed).not.toHaveBeenCalled();
    },
  );

  // If dispatch succeeds but the follow-up markReminderSent write throws
  // (e.g. a transient DB error), the email was already delivered: the row
  // must stay `sending`, not be marked failed or have its claim released.
  it("leaves the row sending (no failed mark, no claim release) when markReminderSent throws after a successful dispatch", async () => {
    const mockReminders = createMockRemindersService();
    mockReminders.markReminderSent.mockRejectedValue(new Error("DB write timed out"));
    const mockEmail = createMockEmailService();

    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });
    const job = createMockJob(defaultJobData);

    await expect((processor as unknown as ProcessorTestSeam).processJob(job)).rejects.toThrow(
      "DB write timed out",
    );

    expect(mockReminders.markReminderFailed).not.toHaveBeenCalled();
    expect(mockReminders.releaseExecutionClaim).not.toHaveBeenCalled();
  });

  // Compare-and-set short-circuit: a retry (or duplicate worker, or admin
  // job.retry()) whose execution is no longer `queued` loses the claim and MUST
  // send nothing — the guard against double-delivery.
  it("short-circuits without sending when the execution is already claimed", async () => {
    const mockReminders = createMockRemindersService();
    mockReminders.claimExecutionForSending.mockResolvedValue(null);
    const mockEmail = createMockEmailService();
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });
    const job = createMockJob(defaultJobData);

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(mockEmail.sendMail).not.toHaveBeenCalled();
    expect(mockEmail.sendMailMultipart).not.toHaveBeenCalled();
    expect(mockReminders.markReminderSent).not.toHaveBeenCalled();
  });

  it("rejects a pre-contract job before it can claim the execution", async () => {
    const mockReminders = createMockRemindersService();
    const mockEmail = createMockEmailService();
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });
    const preContractJob = createMockJob({
      executionId: "pre-contract-exec",
      recipientEmail: "lead@example.test",
      reportPeriod: "2026-04-07 – 2026-04-13",
    } as unknown as EmailReminderJobData);

    await expect(
      (processor as unknown as ProcessorTestSeam).processJob(preContractJob),
    ).rejects.toThrow();

    expect(mockReminders.claimExecutionForSending).not.toHaveBeenCalled();
    expect(mockEmail.sendMail).not.toHaveBeenCalled();
    expect(mockEmail.sendMailMultipart).not.toHaveBeenCalled();
    expect(mockReminders.markReminderSent).not.toHaveBeenCalled();
  });

  it("waits for the execution claim to resolve before sending", async () => {
    const mockReminders = createMockRemindersService();
    const { promise: claimPending, resolve: resolveClaim } =
      Promise.withResolvers<EmailReminderJobData>();
    mockReminders.claimExecutionForSending.mockReturnValue(claimPending);
    const mockEmail = createMockEmailService();
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });
    const job = createMockJob(defaultJobData);

    const processing = (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(mockReminders.claimExecutionForSending).toHaveBeenCalledWith("exec-1");
    expect(mockEmail.sendMailMultipart).not.toHaveBeenCalled();

    resolveClaim(defaultJobData);
    await processing;

    expect(mockEmail.sendMailMultipart).toHaveBeenCalledOnce();
  });

  it('renders and sends the deadline template for kind: "deadline" jobs', async () => {
    vi.mocked(renderEmail).mockResolvedValue(renderedEmailFixture);
    const mockReminders = createMockRemindersService();
    const mockEmail = createMockEmailService();
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });
    const job = createMockJob(deadlineJobData);

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(renderEmail).toHaveBeenCalledWith(
      {
        kind: "deadline",
        props: {
          leadName: deadlineJobData.leadName,
          reportPeriod: deadlineJobData.reportPeriod,
          deadlineIso: deadlineJobData.deadlineIso,
          sectionUrl: deadlineJobData.sectionUrl,
          organization: deadlineJobData.organization,
        },
      },
      { locale: "ru", timeZone: "Europe/Moscow" },
    );
    expect(mockEmail.sendMailMultipart).toHaveBeenCalledWith(
      deadlineJobData.recipientEmail,
      {
        subject: renderedEmailFixture.subject,
        html: renderedEmailFixture.html,
        text: renderedEmailFixture.text,
      },
      null,
    );
  });

  it('renders and sends the escalation template for kind: "escalation" jobs', async () => {
    vi.mocked(renderEmail).mockResolvedValue(renderedEmailFixture);
    const mockReminders = createMockRemindersService(escalationJobData);
    const mockEmail = createMockEmailService();
    const processor = new EmailReminderProcessor(mockReminders as never, mockEmail, {
      env: STUB_ENV,
      snapshot: createMockSnapshotAdminService() as never,
    });
    const job = createMockJob(escalationJobData);

    await (processor as unknown as ProcessorTestSeam).processJob(job);

    expect(renderEmail).toHaveBeenCalledWith(
      {
        kind: "escalation",
        props: {
          headName: escalationJobData.headName,
          reportPeriod: escalationJobData.reportPeriod,
          dashboardUrl: escalationJobData.dashboardUrl,
          lateLeads: escalationJobData.lateLeads,
          organization: escalationJobData.organization,
        },
      },
      { locale: "ru", timeZone: "Europe/Moscow" },
    );
    expect(mockEmail.sendMailMultipart).toHaveBeenCalledWith(
      escalationJobData.recipientEmail,
      {
        subject: renderedEmailFixture.subject,
        html: renderedEmailFixture.html,
        text: renderedEmailFixture.text,
      },
      null,
    );
  });

  it("renders English emails in both handlers when EMAIL_LOCALE=en", async () => {
    const actualEmail = await vi.importActual<typeof import("../../../modules/email/index.js")>(
      "../../../modules/email/index.js",
    );
    vi.mocked(renderEmail).mockImplementation(actualEmail.renderEmail);
    const enEnv = { ...STUB_ENV, EMAIL_LOCALE: "en" as const };

    const deadlineEmail = createMockEmailService();
    const deadlineProcessor = new EmailReminderProcessor(
      createMockRemindersService(deadlineJobData) as never,
      deadlineEmail,
      { env: enEnv, snapshot: createMockSnapshotAdminService() as never },
    );
    await (deadlineProcessor as unknown as ProcessorTestSeam).processJob(
      createMockJob(deadlineJobData),
    );

    const escalationEmail = createMockEmailService();
    const escalationProcessor = new EmailReminderProcessor(
      createMockRemindersService(escalationJobData) as never,
      escalationEmail,
      { env: enEnv, snapshot: createMockSnapshotAdminService() as never },
    );
    await (escalationProcessor as unknown as ProcessorTestSeam).processJob(
      createMockJob(escalationJobData),
    );

    expect(renderEmail).toHaveBeenNthCalledWith(1, expect.objectContaining({ kind: "deadline" }), {
      locale: "en",
      timeZone: "Europe/Moscow",
    });
    expect(renderEmail).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ kind: "escalation" }),
      { locale: "en", timeZone: "Europe/Moscow" },
    );
    expect(deadlineEmail.sendMailMultipart).toHaveBeenCalledWith(
      deadlineJobData.recipientEmail,
      expect.objectContaining({
        subject: `[Acme] Reminder: ${deadlineJobData.reportPeriod} report section deadline`,
        html: expect.stringContaining('<html lang="en">') as unknown,
        text: expect.stringContaining("Hi Jane Lead,") as unknown,
      }),
      null,
    );
    expect(escalationEmail.sendMailMultipart).toHaveBeenCalledWith(
      escalationJobData.recipientEmail,
      expect.objectContaining({
        subject: "[Acme] Action required: 1 late section of the 2026-04-07 – 2026-04-13 report",
        html: expect.stringContaining('<html lang="en">') as unknown,
        text: expect.stringContaining("Hello Head Person,") as unknown,
      }),
      null,
    );
  });
});
