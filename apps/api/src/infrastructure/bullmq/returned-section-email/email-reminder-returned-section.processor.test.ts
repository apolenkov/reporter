import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@nestjs/common", async (importActual) => ({
  ...(await importActual<typeof import("@nestjs/common")>()),
  Injectable: () => (target: unknown) => target,
}));

vi.mock("bullmq", () => ({
  Worker: class {
    on() {
      /* intentionally empty: prevents a Redis connection in unit tests */
    }
    close() {
      return Promise.resolve();
    }
  },
}));

vi.mock("../../../modules/reminders/index.js", () => ({
  parseReminderQueueJobData: (data: unknown) => data,
  RemindersService: class {
    readonly stub = true;
  },
}));

vi.mock("../../../modules/admin/index.js", () => ({
  SnapshotAdminService: class {
    readonly stub = true;
  },
}));

vi.mock("../../../modules/email/index.js", () => ({
  renderEmail: vi.fn(),
}));

import { renderEmail } from "../../../modules/email/index.js";
import type { EmailPort } from "../../email/email.service.js";
import {
  createMockJob,
  EmailReminderProcessor,
  type ProcessorTestSeam,
  renderedEmailFixture,
  STUB_ENV,
} from "../email-reminder.processor.fixtures.js";
import type { EmailReminderJobData } from "../email-reminder/email-reminder.processor.js";

const RETURNED_SECTION_JOB_DATA: EmailReminderJobData = {
  contractVersion: 1,
  executionId: "returned-exec-1",
  recipientEmail: "lead@example.test",
  kind: "returnedSection",
  leadName: "Lead One",
  reviewerName: "Head Two",
  reportPeriod: "2026-04-13 → 2026-04-19",
  reason: "Add the missing risk owner.",
  sectionUrl: "https://app.example.test/lead/report/r-1",
  organization: { shortName: "Demo", fullName: "Demo Department" },
};

function createMockEmailService() {
  return {
    sendMail: vi.fn<EmailPort["sendMail"]>().mockResolvedValue(undefined),
    sendMailMultipart: vi.fn<EmailPort["sendMailMultipart"]>().mockResolvedValue(undefined),
  };
}

function createMockSnapshot() {
  return {
    getSettings: vi.fn().mockResolvedValue({
      notificationFromEmail: null,
      defaultTimezone: "Europe/Moscow",
    }),
  };
}

function createMockReminders(claim: EmailReminderJobData | null = RETURNED_SECTION_JOB_DATA) {
  return {
    claimExecutionForSending: vi.fn(),
    markReminderSent: vi.fn(),
    markReminderFailed: vi.fn(),
    releaseExecutionClaim: vi.fn(),
    claimReturnedSectionEmailForSending: vi.fn().mockResolvedValue(claim),
    markReturnedSectionEmailSent: vi.fn().mockResolvedValue(undefined),
    markReturnedSectionEmailFailed: vi.fn().mockResolvedValue(undefined),
    releaseReturnedSectionEmailClaim: vi.fn().mockResolvedValue(undefined),
  };
}

function buildProcessor(reminders: ReturnType<typeof createMockReminders>) {
  const email = createMockEmailService();
  const processor = new EmailReminderProcessor(reminders as never, email, {
    env: STUB_ENV,
    snapshot: createMockSnapshot() as never,
  });
  return { processor, email };
}

describe("EmailReminderProcessor — returned-section jobs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(renderEmail).mockResolvedValue(renderedEmailFixture);
  });

  it("claims the outbox row, renders the returned-section template and marks it sent", async () => {
    const reminders = createMockReminders();
    const { processor, email } = buildProcessor(reminders);

    await (processor as unknown as ProcessorTestSeam).processJob(
      createMockJob(RETURNED_SECTION_JOB_DATA),
    );

    expect(reminders.claimReturnedSectionEmailForSending).toHaveBeenCalledWith("returned-exec-1");
    expect(reminders.claimExecutionForSending).not.toHaveBeenCalled();
    expect(renderEmail).toHaveBeenCalledWith(
      {
        kind: "returnedSection",
        props: {
          leadName: RETURNED_SECTION_JOB_DATA.leadName,
          reviewerName: RETURNED_SECTION_JOB_DATA.reviewerName,
          reportPeriod: RETURNED_SECTION_JOB_DATA.reportPeriod,
          reason: RETURNED_SECTION_JOB_DATA.reason,
          sectionUrl: RETURNED_SECTION_JOB_DATA.sectionUrl,
          organization: RETURNED_SECTION_JOB_DATA.organization,
        },
      },
      { locale: "ru", timeZone: "Europe/Moscow" },
    );
    expect(email.sendMailMultipart).toHaveBeenCalledWith(
      "lead@example.test",
      renderedEmailFixture,
      null,
    );
    expect(reminders.markReturnedSectionEmailSent).toHaveBeenCalledWith("returned-exec-1");
    expect(reminders.markReminderSent).not.toHaveBeenCalled();
  });

  it("short-circuits without sending when the returned-section claim is skipped", async () => {
    const reminders = createMockReminders(null);
    const { processor, email } = buildProcessor(reminders);

    await (processor as unknown as ProcessorTestSeam).processJob(
      createMockJob(RETURNED_SECTION_JOB_DATA),
    );

    expect(email.sendMailMultipart).not.toHaveBeenCalled();
    expect(reminders.markReturnedSectionEmailSent).not.toHaveBeenCalled();
  });

  it("releases an intermediate SMTP failure through the returned-section lifecycle", async () => {
    const reminders = createMockReminders();
    const { processor, email } = buildProcessor(reminders);
    email.sendMailMultipart.mockRejectedValue(new Error("SMTP error"));

    await expect(
      (processor as unknown as ProcessorTestSeam).processJob(
        createMockJob(RETURNED_SECTION_JOB_DATA, 0, 3),
      ),
    ).rejects.toThrow("SMTP error");

    expect(reminders.markReturnedSectionEmailSent).not.toHaveBeenCalled();
    expect(reminders.releaseReturnedSectionEmailClaim).toHaveBeenCalledWith("returned-exec-1");
    expect(reminders.markReturnedSectionEmailFailed).not.toHaveBeenCalled();
  });

  it("marks the returned-section email failed on the final SMTP attempt", async () => {
    const reminders = createMockReminders();
    const { processor, email } = buildProcessor(reminders);
    const refusal = new Error("550 5.1.1 <lead@example.test>: Recipient address rejected");
    email.sendMailMultipart.mockRejectedValue(refusal);

    const thrown: unknown = await (processor as unknown as ProcessorTestSeam)
      .processJob(createMockJob(RETURNED_SECTION_JOB_DATA, 2, 3))
      .catch((error: unknown) => error);

    expect(refusal.stack).toContain("lead@example.test");
    expect(thrown).toBeInstanceOf(Error);
    const { message, stack } = thrown as Error;
    expect(message).toBe("550 5.1.1 <[redacted]>: Recipient address rejected");
    expect(stack).toContain(message);
    expect(stack).not.toContain("lead@example.test");

    expect(reminders.markReturnedSectionEmailSent).not.toHaveBeenCalled();
    expect(reminders.markReturnedSectionEmailFailed).toHaveBeenCalledWith(
      "returned-exec-1",
      "550 5.1.1 <[redacted]>: Recipient address rejected",
    );
  });
});
