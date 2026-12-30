import { describe, expect, it } from "vitest";

import { omitProperties } from "../../object/omit-properties.js";
import { publishedReportSnapshotSchema } from "../report/report/report.schema.js";
import {
  adminSnapshotRestoreSchema,
  adminSnapshotSchema,
} from "./report-admin/report-admin.schema.js";

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const GROUP_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REPORT_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const POLICY_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const RULE_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const EXECUTION_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const PROJECT_ID = "10000000-0000-4000-8000-000000000001";
const ALTERNATE_ID = "20000000-0000-4000-8000-000000000002";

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

function group() {
  return {
    id: GROUP_ID,
    name: "Reporting Group",
    description: null,
    archived: false,
    headUserId: null,
  };
}

describe("adminSnapshotSchema — reporting group restore integrity", () => {
  it.each(["lead", "head", "admin"] as const)(
    "rejects a %s snapshot user without reportingGroupId",
    (role) => {
      const result = adminSnapshotSchema.safeParse(snapshotWithUser(user(role)));

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              path: ["users", 0, "reportingGroupId"],
            }),
          ]),
        );
      }
    },
  );

  it("accepts a viewer without a reporting group", () => {
    expect(adminSnapshotSchema.safeParse(snapshotWithUser(user("viewer"))).success).toBe(true);
  });

  it("requires an explicit user lifecycle flag in a restore snapshot", () => {
    const withoutLifecycleFlag = omitProperties(user("viewer"), ["isActive"]);

    expect(adminSnapshotSchema.safeParse(snapshotWithUser(withoutLifecycleFlag)).success).toBe(
      false,
    );
  });

  it("accepts a non-viewer with an explicit reporting group", () => {
    const snapshot = snapshotWithUser({
      ...user("lead"),
      reportingGroupId: GROUP_ID,
    });
    expect(adminSnapshotSchema.safeParse({ ...snapshot, groups: [group()] }).success).toBe(true);
  });
});

describe("adminSnapshotSchema — Head membership", () => {
  it.each([
    { role: "head", headedIds: [GROUP_ID], isActive: true, valid: true },
    { role: "head", headedIds: [GROUP_ID], isActive: false, valid: true },
    { role: "head", headedIds: [ALTERNATE_ID], isActive: true, valid: false },
    {
      role: "head",
      headedIds: [GROUP_ID, ALTERNATE_ID],
      isActive: true,
      valid: false,
    },
    { role: "admin", headedIds: [ALTERNATE_ID], isActive: true, valid: true },
    {
      role: "admin",
      headedIds: [GROUP_ID, ALTERNATE_ID],
      isActive: false,
      valid: true,
    },
  ] as const)(
    "validates $role/$isActive headings $headedIds against snapshot membership",
    ({ role, headedIds, isActive, valid }) => {
      const headedGroupIds: readonly string[] = headedIds;
      const result = adminSnapshotSchema.safeParse({
        ...snapshotWithUser({
          ...user(role),
          reportingGroupId: GROUP_ID,
          isActive,
        }),
        groups: [GROUP_ID, ALTERNATE_ID].map((id) => ({
          ...group(),
          id,
          headUserId: headedGroupIds.includes(id) ? USER_ID : null,
        })),
      });
      expect(result.success).toBe(valid);
      if (!result.success) {
        expect(result.error.issues).toEqual(
          expect.arrayContaining([expect.objectContaining({ path: ["groups", 1, "headUserId"] })]),
        );
      }
    },
  );
});

describe("adminSnapshotSchema — publisher recovery integrity", () => {
  const period = {
    ...lifecycle,
    status: "published" as const,
    periodState: "published" as const,
    periodStatus: "published" as const,
    publishedAt: "2026-08-30T10:00:00.000Z",
    publishedById: USER_ID,
    publishedSnapshot: {
      ...publishedSnapshot,
      publishedById: USER_ID,
      publishedByName: "User Example",
    },
  };

  it("requires every publishedById to reference a snapshot user", () => {
    const snapshot = {
      ...snapshotWithUser(user("viewer")),
      periods: [period],
    };
    expect(adminSnapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(adminSnapshotSchema.safeParse({ ...snapshot, users: [] }).success).toBe(false);
  });

  describe("period order", () => {
    const INVERTED = { periodStart: "2026-08-30", periodEnd: "2026-08-24" };
    const messages = (snapshot: unknown): string[] => {
      const result = adminSnapshotRestoreSchema.safeParse(snapshot);
      return result.success
        ? []
        : (JSON.stringify(result.error.issues).match(
            /Period end must not be before period start\./g,
          ) ?? []);
    };

    it("rejects an inverted row and snapshot envelope", () => {
      const snapshot = {
        ...snapshotWithUser(user("viewer")),
        periods: [
          {
            ...period,
            ...INVERTED,
            publishedSnapshot: { ...period.publishedSnapshot, ...INVERTED },
          },
        ],
      };
      expect(messages(snapshot).length).toBeGreaterThan(0);
    });

    it("rejects an inverted retained envelope on a reopened row", () => {
      const snapshot = {
        ...snapshotWithUser(user("viewer")),
        periods: [
          {
            ...period,
            periodStatus: "reopened" as const,
            periodState: "open" as const,
            publishedSnapshot: {
              ...period.publishedSnapshot,
              ...INVERTED,
            },
          },
        ],
      };
      expect(messages(snapshot).length).toBeGreaterThan(0);
    });

    it("rejects an inverted draft row", () => {
      const snapshot = {
        ...snapshotWithUser(user("viewer")),
        periods: [
          {
            ...lifecycle,
            ...INVERTED,
            weekLabel: null,
            status: "draft" as const,
            publishedSnapshot: null,
          },
        ],
      };
      expect(messages(snapshot).length).toBeGreaterThan(0);
    });

    it("keeps a stored inverted period readable outside restore", () => {
      const snapshot = {
        ...snapshotWithUser(user("viewer")),
        periods: [
          {
            ...period,
            ...INVERTED,
            publishedSnapshot: { ...period.publishedSnapshot, ...INVERTED },
          },
        ],
      };
      expect(adminSnapshotSchema.safeParse(snapshot).success).toBe(true);
      expect(
        publishedReportSnapshotSchema.safeParse({
          ...period.publishedSnapshot,
          ...INVERTED,
        }).success,
      ).toBe(true);
    });

    it("keeps a single-day period valid", () => {
      const day = { periodStart: "2026-08-24", periodEnd: "2026-08-24" };
      const snapshot = {
        ...snapshotWithUser(user("viewer")),
        periods: [
          {
            ...period,
            ...day,
            publishedSnapshot: { ...period.publishedSnapshot, ...day },
          },
        ],
      };
      expect(adminSnapshotRestoreSchema.safeParse(snapshot).success).toBe(true);
    });
  });
});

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

function completeSnapshot() {
  return {
    ...snapshotWithReminderExecution(),
    users: [
      {
        ...user("lead"),
        reportingGroupId: GROUP_ID,
        reportingGroupName: "Reporting Group",
      },
    ],
    groups: [group()],
    projects: [
      {
        id: PROJECT_ID,
        name: "Product",
        archived: false,
        leadId: USER_ID,
        leadName: "User Example",
      },
    ],
  };
}

function firstUser(snapshot: ReturnType<typeof completeSnapshot>) {
  const first = snapshot.users.at(0);
  if (!first) throw new Error("Missing user fixture.");
  return first;
}

type SnapshotCollection =
  "groups" | "periods" | "policies" | "projects" | "reminderExecutions" | "reminderRules" | "users";

function duplicateFirstRow(collection: SnapshotCollection) {
  const snapshot = completeSnapshot();
  const rows: readonly unknown[] = snapshot[collection];
  const first = rows.at(0);
  if (first === undefined) throw new Error(`Missing ${collection} fixture.`);
  return {
    ...snapshot,
    [collection]: [...rows, structuredClone(first)],
  };
}

function secondLead() {
  return {
    ...user("lead"),
    id: ALTERNATE_ID,
    email: "other@example.test",
    reportingGroupId: GROUP_ID,
    reportingGroupName: "Reporting Group",
  };
}

// Reads carry leadIds instead of the leadId/leadName pair for 0 or several leads.
function snapshotWithLeadIds(
  snapshot: ReturnType<typeof completeSnapshot>,
  leadIds: readonly string[],
) {
  const [project] = snapshot.projects;
  if (!project) throw new Error("Missing project fixture.");
  return {
    ...snapshot,
    projects: [{ ...omitProperties(project, ["leadId", "leadName"]), leadIds }],
  };
}

describe("adminSnapshotSchema — deterministic identity and FK closure", () => {
  it.each([
    "users",
    "groups",
    "projects",
    "periods",
    "reminderRules",
    "reminderExecutions",
    "policies",
  ] as const)("rejects duplicate ids in %s", (collection) => {
    const result = adminSnapshotSchema.safeParse(duplicateFirstRow(collection));

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toContainEqual(
        expect.objectContaining({ path: [collection, 1, "id"] }),
      );
    }
  });

  it.each([
    [
      "case-insensitive user email",
      { collection: "users", field: "email" },
      (snapshot: ReturnType<typeof completeSnapshot>) => ({
        ...snapshot,
        users: [
          ...snapshot.users,
          {
            ...firstUser(snapshot),
            id: ALTERNATE_ID,
            email: firstUser(snapshot).email.toUpperCase(),
          },
        ],
      }),
    ],
    [
      "report-policy-version rule tuple",
      { collection: "reminderRules", field: "policyId" },
      (snapshot: ReturnType<typeof completeSnapshot>) => ({
        ...snapshot,
        reminderRules: [
          ...snapshot.reminderRules,
          { ...snapshot.reminderRules[0], id: ALTERNATE_ID },
        ],
      }),
    ],
    [
      "execution dedupe key",
      { collection: "reminderExecutions", field: "dedupeKey" },
      (snapshot: ReturnType<typeof completeSnapshot>) => ({
        ...snapshot,
        reminderExecutions: [
          ...snapshot.reminderExecutions,
          { ...snapshot.reminderExecutions[0], id: ALTERNATE_ID },
        ],
      }),
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("rejects a duplicate %s business key", (_label, { collection, field }, mutate) => {
    const result = adminSnapshotSchema.safeParse(mutate(completeSnapshot()));

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toContainEqual(
        expect.objectContaining({ path: [collection, 1, field] }),
      );
    }
  });

  it("reports repeated business keys in row order against the first row", () => {
    const snapshot = completeSnapshot();
    const first = firstUser(snapshot);
    const result = adminSnapshotSchema.safeParse({
      ...snapshot,
      users: [
        first,
        { ...first, id: ALTERNATE_ID },
        {
          ...first,
          id: "30000000-0000-4000-8000-000000000003",
        },
      ],
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.filter((issue) => issue.path.at(-1) === "email")).toEqual([
        expect.objectContaining({
          path: ["users", 1, "email"],
          message: "User email duplicates users[0].",
        }),
        expect.objectContaining({
          path: ["users", 2, "email"],
          message: "User email duplicates users[0].",
        }),
      ]);
    }
  });

  it.each([
    [
      "user group",
      ["users", 0, "reportingGroupId"],
      (snapshot: ReturnType<typeof completeSnapshot>) => ({
        ...snapshot,
        users: [{ ...snapshot.users[0], reportingGroupId: ALTERNATE_ID }],
      }),
    ],
    [
      "group head",
      ["groups", 0, "headUserId"],
      (snapshot: ReturnType<typeof completeSnapshot>) => ({
        ...snapshot,
        groups: [{ ...snapshot.groups[0], headUserId: ALTERNATE_ID }],
      }),
    ],
    [
      "project lead",
      ["projects", 0, "leadId"],
      (snapshot: ReturnType<typeof completeSnapshot>) => ({
        ...snapshot,
        projects: [{ ...snapshot.projects[0], leadId: ALTERNATE_ID }],
      }),
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("rejects a cross-snapshot %s reference", (_label, path, mutate) => {
    const result = adminSnapshotSchema.safeParse(mutate(completeSnapshot()));

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toContainEqual(expect.objectContaining({ path }));
    }
  });

  it("requires a group head reference to resolve to a head or admin", () => {
    const snapshot = completeSnapshot();
    const result = adminSnapshotSchema.safeParse({
      ...snapshot,
      groups: [{ ...snapshot.groups[0], headUserId: USER_ID }],
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toContainEqual(
        expect.objectContaining({ path: ["groups", 0, "headUserId"] }),
      );
    }
  });

  it("rejects a rule kind that differs from its policy", () => {
    const snapshot = completeSnapshot();
    const result = adminSnapshotSchema.safeParse({
      ...snapshot,
      reminderRules: [{ ...snapshot.reminderRules[0], kind: "escalation" }],
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toContainEqual(
        expect.objectContaining({ path: ["reminderRules", 0, "kind"] }),
      );
    }
  });

  it("rejects an invalid policy kind-audience pair through recovery", () => {
    const snapshot = completeSnapshot();
    expect(
      adminSnapshotSchema.safeParse({
        ...snapshot,
        policies: [{ ...snapshot.policies[0], audience: "head-of-late" }],
      }).success,
    ).toBe(false);
  });
});

describe("adminSnapshotSchema — project leadIds assignment", () => {
  it("accepts a project with no leads and keeps the empty selection", () => {
    const result = adminSnapshotSchema.safeParse(snapshotWithLeadIds(completeSnapshot(), []));

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.projects[0]).toMatchObject({ leadIds: [] });
    }
  });

  it("accepts two known leads and keeps both ids", () => {
    const snapshot = completeSnapshot();
    const result = adminSnapshotSchema.safeParse(
      snapshotWithLeadIds({ ...snapshot, users: [...snapshot.users, secondLead()] }, [
        USER_ID,
        ALTERNATE_ID,
      ]),
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.projects[0]).toMatchObject({ leadIds: [USER_ID, ALTERNATE_ID] });
    }
  });

  it("rejects leadIds referencing a user missing from the snapshot", () => {
    const snapshot = completeSnapshot();
    const result = adminSnapshotSchema.safeParse(
      snapshotWithLeadIds({ ...snapshot, users: [...snapshot.users, secondLead()] }, [
        USER_ID,
        "30000000-0000-4000-8000-000000000003",
      ]),
    );

    expect(result.success).toBe(false);
  });

  it("rejects duplicate ids within leadIds", () => {
    const result = adminSnapshotSchema.safeParse(
      snapshotWithLeadIds(completeSnapshot(), [USER_ID, USER_ID]),
    );

    expect(result.success).toBe(false);
  });

  it("rejects leadIds combined with the single-lead leadId/leadName pair", () => {
    const snapshot = completeSnapshot();
    const result = adminSnapshotSchema.safeParse({
      ...snapshot,
      projects: [{ ...snapshot.projects[0], leadIds: [USER_ID] }],
    });

    expect(result.success).toBe(false);
  });
});
