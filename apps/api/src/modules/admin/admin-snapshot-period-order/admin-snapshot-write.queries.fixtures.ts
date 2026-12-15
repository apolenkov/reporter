import { adminSnapshotReminderExecutionSchema } from "@weeklyreport/shared";

export function sqlText(value: unknown): string {
  if (typeof value !== "object" || value === null || !("sql" in value)) {
    return "";
  }
  return typeof value.sql === "string" ? value.sql : "";
}

export const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

export const REPORT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export const SECTION_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

export const AUTHOR_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

export const GROUP_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

export const STABLE_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

export const ACTIVITY_ID = "10000000-0000-4000-8000-000000000001";

export const PROJECT_ID = "10000000-0000-4000-8000-000000000002";

export const executionCreatedAt = new Date("2026-04-10T08:00:00.000Z");

export const executionUpdatedAt = new Date("2026-04-10T08:30:00.000Z");

export const queuePayload = {
  contractVersion: 1,
  kind: "deadline",
  cycleDate: "2026-04-10",
  leadName: "Lead Example",
  reportPeriod: "2026-04-06 → 2026-04-12",
  deadlineIso: "2026-04-10T09:00:00.000Z",
  sectionUrl: "https://example.test/lead/report/cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  organization: {
    shortName: "Demo",
    fullName: "Example Software Department",
  },
} as const;

export const recoveryExecution = adminSnapshotReminderExecutionSchema.parse({
  id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  ruleId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  reportId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  dedupeKey: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee:deadline:2026-04-10:lead@example.test",
  status: "queued",
  scheduledFor: new Date("2026-04-10T09:00:00.000Z"),
  sentAt: null,
  recipientEmail: "lead@example.test",
  errorMessage: null,
  queuePayload,
  createdAt: executionCreatedAt,
  updatedAt: executionUpdatedAt,
});

export const liveExecution = (
  status: "pending" | "sending" | "sent" | "failed",
): {
  id: string;
  ruleId: string;
  recipientEmail: string;
  dedupeKey: string;
  status: "failed" | "sending" | "sent" | "pending";
  sentAt: Date | null;
  error: string | null;
  queuePayload: {
    readonly contractVersion: 1;
    readonly kind: "deadline";
    readonly cycleDate: "2026-04-10";
    readonly leadName: "Lead Example";
    readonly reportPeriod: "2026-04-06 → 2026-04-12";
    readonly deadlineIso: "2026-04-10T09:00:00.000Z";
    readonly sectionUrl: "https://example.test/lead/report/cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    readonly organization: {
      readonly shortName: "Demo";
      readonly fullName: "Example Software Department";
    };
  };
  createdAt: Date;
  updatedAt: Date;
} => ({
  id: recoveryExecution.id,
  ruleId: recoveryExecution.ruleId,
  recipientEmail: recoveryExecution.recipientEmail,
  dedupeKey: recoveryExecution.dedupeKey,
  status,
  sentAt: status === "sent" ? new Date("2026-04-10T09:01:00.000Z") : null,
  error: status === "failed" ? "terminal SMTP failure" : null,
  queuePayload,
  createdAt: executionCreatedAt,
  updatedAt: new Date("2026-04-10T10:00:00.000Z"),
});

function requiredDateRecoverySnapshotImpl() {
  const deadline = recoveryExecution.scheduledFor;
  const policyId = "10000000-0000-4000-8000-000000000099";
  return {
    users: [],
    groups: [],
    projects: [],
    periods: [
      {
        id: recoveryExecution.reportId,
        periodStart: new Date("2026-04-06T00:00:00.000Z"),
        periodEnd: new Date("2026-04-12T23:59:59.000Z"),
        deadline,
        weekLabel: null,
        status: "draft",
        periodState: "open",
        periodStatus: "open",
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
        publishedSnapshot: null,
      },
    ],
    policies: [
      {
        id: policyId,
        kind: "deadline",
        offsetMinutes: 0,
        timezone: "Europe/Moscow",
        audience: "lead-with-draft",
        active: true,
        validFrom: new Date("2026-01-01T00:00:00.000Z"),
        validUntil: null,
      },
    ],
    reminderRules: [
      {
        id: recoveryExecution.ruleId,
        reportId: recoveryExecution.reportId,
        policyId,
        kind: "deadline",
        fireAt: deadline,
        deadline,
        timezone: "Europe/Moscow",
        status: "active",
        version: 1,
      },
    ],
    reminderExecutions: [recoveryExecution],
  };
}
export function requiredDateRecoverySnapshot(): ReturnType<
  typeof requiredDateRecoverySnapshotImpl
> {
  return requiredDateRecoverySnapshotImpl();
}
