import { describe, expect, it } from "vitest";

import { adminUserInputSchema, adminUserSchema } from "./admin-user.schema.js";
import {
  adminReminderRuleSchema,
  adminSnapshotReminderExecutionSchema,
  adminSnapshotReminderRuleSchema,
} from "./reminder-recovery.schema.js";
import {
  adminSnapshotRestoreSchema,
  adminSnapshotSchema,
} from "./report-admin/report-admin.schema.js";

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REPORT_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const POLICY_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const RULE_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const EXECUTION_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";

const lifecycle = {
  id: REPORT_ID,
  periodStart: "2026-08-24",
  periodEnd: "2026-08-30",
  deadline: null,
  weekLabel: null,
  periodState: "open",
  periodStatus: "open",
  archived: false,
  autoPublished: false,
  autoArchived: false,
  publishedAt: null,
  publishedById: null,
  reopenedAt: null,
} as const;

const publishedSnapshot = {
  reportId: REPORT_ID,
  periodStart: "2026-08-24",
  periodEnd: "2026-08-30",
  deadline: null,
  status: "published",
  publishedAt: "2026-08-30T10:00:00.000Z",
  publishedById: null,
  publishedByName: null,
  portfolioOverview: {
    status: "green",
    totals: { green: 0, yellow: 0, red: 0 },
  },
  sections: [],
};

function snapshotWithUser(user: Record<string, unknown>) {
  return {
    users: [user],
    groups: [],
    projects: [],
    periods: [],
    reminderRules: [],
    reminderExecutions: [],
    policies: [],
  };
}

function user(role: "lead" | "head" | "admin" | "viewer") {
  return {
    id: USER_ID,
    email: "user@example.test",
    name: "User Example",
    lastName: "User",
    firstName: "Example",
    middleName: null,
    position: null,
    role,
    isActive: true,
  };
}

const reminderPayload = {
  contractVersion: 1,
  kind: "deadline",
  cycleDate: "2026-08-29",
  leadName: "Lead Example",
  reportPeriod: "2026-08-24 → 2026-08-30",
  deadlineIso: "2026-08-29T15:00:00.000Z",
  sectionUrl: `https://reports.example.test/lead/report/${REPORT_ID}`,
  organization: {
    shortName: "Demo",
    fullName: "Example Software Department",
  },
} as const;

function snapshotWithReminderExecution() {
  return {
    users: [],
    groups: [],
    projects: [],
    periods: [
      {
        ...lifecycle,
        status: "draft",
        deadline: "2026-08-29T15:00:00.000Z",
        publishedSnapshot: null,
      },
    ],
    policies: [
      {
        id: POLICY_ID,
        kind: "deadline",
        offsetMinutes: 0,
        timezone: "Europe/Moscow",
        audience: "lead-with-draft",
        active: true,
        validFrom: "2026-01-01T00:00:00.000Z",
        validUntil: null,
      },
    ],
    reminderRules: [
      {
        id: RULE_ID,
        reportId: REPORT_ID,
        policyId: POLICY_ID,
        kind: "deadline",
        fireAt: "2026-08-29T15:00:00.000Z",
        deadline: "2026-08-29T15:00:00.000Z",
        timezone: "Europe/Moscow",
        status: "active",
        version: 1,
      },
    ],
    reminderExecutions: [
      {
        id: EXECUTION_ID,
        ruleId: RULE_ID,
        reportId: REPORT_ID,
        dedupeKey: `${RULE_ID}:deadline:2026-08-29:lead@example.test`,
        status: "queued",
        scheduledFor: "2026-08-29T15:00:00.000Z",
        sentAt: null,
        recipientEmail: "lead@example.test",
        errorMessage: null,
        queuePayload: reminderPayload,
        createdAt: "2026-08-29T14:00:00.000Z",
        updatedAt: "2026-08-29T14:00:00.000Z",
      },
    ],
  };
}

describe("adminUserInputSchema — safe text on write", () => {
  it.each(["name", "lastName", "firstName"] as const)("rejects an invisible-only %s", (field) => {
    const result = adminUserInputSchema.safeParse({
      ...user("lead"),
      [field]: "\u200B",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a whitespace-only position", () => {
    const result = adminUserInputSchema.safeParse({
      ...user("lead"),
      position: " ".repeat(3),
    });
    expect(result.success).toBe(false);
  });

  it("rejects a null byte in middleName", () => {
    const result = adminUserInputSchema.safeParse({
      ...user("lead"),
      middleName: "Иван\u0000",
    });
    expect(result.success).toBe(false);
  });

  it("keeps nullable middleName and position optional", () => {
    const result = adminUserInputSchema.safeParse({
      ...user("lead"),
      middleName: null,
      position: null,
    });
    expect(result.success).toBe(true);
  });

  it("keeps visible multilingual text verbatim", () => {
    const result = adminUserInputSchema.parse({
      ...user("lead"),
      name: "Петров Алексей Иванович",
      lastName: "Петров",
      firstName: "Алексей",
      middleName: "Иванович",
      position: "Тимлид 👩‍💻",
    });
    expect(result.position).toBe("Тимлид 👩‍💻");
    expect(result.name).toBe("Петров Алексей Иванович");
  });
});

describe("adminUserSchema — read contract does not tighten stored values", () => {
  it("parses a stored user with whitespace-only position and a null byte in middleName", () => {
    const result = adminUserSchema.safeParse({
      ...user("lead"),
      middleName: "Иван\u0000",
      position: " ".repeat(3),
    });
    expect(result.success).toBe(true);
  });
});

const REQUIRED_DATE_MESSAGE = "A required reminder date must not be null.";

function nullRequiredDateSnapshot(
  collection: "reminderRules" | "reminderExecutions",
  field: string,
) {
  const snapshot = snapshotWithReminderExecution();
  return collection === "reminderRules"
    ? {
        ...snapshot,
        reminderRules: [{ ...snapshot.reminderRules[0], [field]: null }],
      }
    : {
        ...snapshot,
        reminderExecutions: [{ ...snapshot.reminderExecutions[0], [field]: null }],
      };
}

function expectRequiredDateIssue(
  collection: "reminderRules" | "reminderExecutions",
  field: string,
  invalid: ReturnType<typeof nullRequiredDateSnapshot>,
): void {
  const result = adminSnapshotSchema.safeParse(invalid);

  expect(result.success).toBe(false);
  if (!result.success) {
    // A null date is reported once, on its own field: derived cross-checks
    // must not add a second "must match" issue for the same path.
    const issuesOnField = result.error.issues.filter(
      (issue) =>
        issue.path.length === 3 &&
        issue.path[0] === collection &&
        issue.path[1] === 0 &&
        issue.path[2] === field,
    );
    expect(issuesOnField).toEqual([
      expect.objectContaining({
        path: [collection, 0, field],
        message: REQUIRED_DATE_MESSAGE,
      }),
    ]);
  }
}

describe("reminder recovery — mandatory dates reject null", () => {
  it.each([
    ["reminderExecutions", "createdAt"],
    ["reminderExecutions", "updatedAt"],
    ["reminderRules", "fireAt"],
    ["reminderRules", "deadline"],
    ["reminderExecutions", "scheduledFor"],
  ] as const)("rejects a null %s.%s before coercion", (collection, field) => {
    expectRequiredDateIssue(collection, field, nullRequiredDateSnapshot(collection, field));
  });

  it("keeps the epoch instant valid for a rule fire time", () => {
    const rule = snapshotWithReminderExecution().reminderRules[0];
    for (const fireAt of [new Date(0), "1970-01-01T00:00:00.000Z"]) {
      const result = adminReminderRuleSchema.safeParse({ ...rule, fireAt });

      expect(result.success).toBe(true);
      expect(result.data?.fireAt.getTime()).toBe(0);
    }
  });

  it("parses a Date and an ISO string of one instant to equal times", () => {
    const instant = new Date("2026-08-29T15:00:00.000Z");
    const base = snapshotWithReminderExecution();
    const rule = adminSnapshotReminderRuleSchema.parse({
      ...base.reminderRules[0],
      fireAt: instant,
      deadline: instant.toISOString(),
    });
    const execution = adminSnapshotReminderExecutionSchema.parse({
      ...base.reminderExecutions[0],
      scheduledFor: instant,
      createdAt: instant.toISOString(),
      updatedAt: instant,
    });

    expect(rule.fireAt.getTime()).toBe(instant.getTime());
    expect(rule.deadline.getTime()).toBe(instant.getTime());
    expect(execution.scheduledFor.getTime()).toBe(instant.getTime());
    expect(execution.createdAt.getTime()).toBe(instant.getTime());
    expect(execution.updatedAt.getTime()).toBe(instant.getTime());
    expect(execution.sentAt).toBeNull();
  });
});

describe("adminSnapshotSchema — autoArchived requires an archived period", () => {
  const autoArchivedPublication = {
    ...lifecycle,
    status: "published" as const,
    periodState: "published" as const,
    periodStatus: "published" as const,
    publishedAt: "2026-08-30T10:00:00.000Z",
    publishedById: null,
    publishedSnapshot,
    autoArchived: true,
  };
  const hasAutoArchivedIssue = (
    result: ReturnType<typeof adminSnapshotSchema.safeParse>,
  ): boolean =>
    !result.success && result.error.issues.some((issue) => issue.path.at(-1) === "autoArchived");

  it.each([
    ["snapshot", adminSnapshotSchema],
    ["restore", adminSnapshotRestoreSchema],
  ] as const)(
    "rejects autoArchived on a non-archived publication through the %s schema",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    (_label, schema) => {
      const snapshot = {
        ...snapshotWithUser(user("viewer")),
        periods: [{ ...autoArchivedPublication, archived: false }],
      };

      expect(hasAutoArchivedIssue(schema.safeParse(snapshot))).toBe(true);
    },
  );

  it("accepts autoArchived on an archived publication", () => {
    const snapshot = {
      ...snapshotWithUser(user("viewer")),
      periods: [
        {
          ...autoArchivedPublication,
          archived: true,
          periodState: "archived" as const,
        },
      ],
    };

    expect(adminSnapshotSchema.safeParse(snapshot).success).toBe(true);
  });

  it("rejects autoArchived on an archived draft", () => {
    const snapshot = {
      ...snapshotWithUser(user("viewer")),
      periods: [
        {
          ...lifecycle,
          status: "draft" as const,
          publishedSnapshot: null,
          archived: true,
          autoArchived: true,
        },
      ],
    };

    expect(hasAutoArchivedIssue(adminSnapshotSchema.safeParse(snapshot))).toBe(true);
  });

  it("accepts an ISO expectedUpdatedAt on user input and reads updatedAt", () => {
    const stamp = "2026-07-15T10:00:00.000Z";
    const input = adminUserInputSchema.parse({
      id: USER_ID,
      email: "user@example.test",
      name: "User Example",
      lastName: "User",
      firstName: "Example",
      middleName: null,
      position: null,
      role: "lead",
      reportingGroupId: null,
      isActive: true,
      expectedUpdatedAt: stamp,
    });
    expect(input.expectedUpdatedAt).toEqual(new Date(stamp));

    const read = adminUserSchema.parse({
      id: USER_ID,
      email: "user@example.test",
      name: "User Example",
      lastName: "User",
      firstName: "Example",
      middleName: null,
      position: null,
      role: "lead",
      reportingGroupId: null,
      reportingGroupName: null,
      isActive: true,
      updatedAt: stamp,
    });
    expect(read.updatedAt).toEqual(new Date(stamp));
  });
});
