import { reportSectionReadModelSchema } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined";
import { contentSummary } from "../ui/dashboard-source-slot/lead-row-format";
import { mapReviewDashboardData, mapWeeklyDashboardData } from "./dashboard";
import {
  QUEUE_NOW,
  queueActivity,
  queueActivityRow,
  queueLeadId,
  queueReport,
  queueReviewRow,
  queueSection,
  queueVerdict,
} from "./dashboard-queue.fixtures";

describe("dashboard submissions KPI", () => {
  it("adds up when org-wide totals exceed the visible group sections", () => {
    const groupSections = Array.from({ length: 8 }, (_, index) =>
      queueSection(queueLeadId(index + 1), `Lead ${index + 1}`, index < 3 ? "submitted" : "draft"),
    );
    // Head sees 8 group sections but the report counts 3 of 10 org-wide.
    const { kpi } = mapWeeklyDashboardData({
      weeklyReport: queueReport(groupSections, "open", 10),
    });

    expect([
      kpi.submitted,
      kpi.total,
      kpi.pendingCount,
      kpi.groupSubmitted,
      kpi.groupTotal,
      kpi.groupPendingCount,
    ]).toEqual([3, 10, 7, 3, 8, 5]);
  });
});

describe("dashboard deadline KPI", () => {
  it("names the deadline on the organization's clock", () => {
    const { kpi } = mapWeeklyDashboardData({
      weeklyReport: {
        ...queueReport([]),
        deadline: new Date("2026-12-31T21:30:00.000Z"),
        organizationTimeZone: "Europe/Moscow",
      },
      locale: "ru",
    });

    expect(kpi.deadlineTime).toBe("пт, 1 янв., 00:30 МСК");
  });
});

describe("dashboard risk KPI", () => {
  it("counts the same rows the Blocked & At Risk list renders", () => {
    const productId = "50000000-0000-4000-8000-000000000001";
    const common = {
      productId,
      productName: "Platform",
      authorId: queueLeadId(1),
      leadName: "Alex Lead",
    };
    const weeklyReport = {
      ...queueReport([]),
      // The red roll-up is folded into the concrete stage escalations.
      escalations: [
        {
          ...common,
          type: "blocked" as const,
          stageName: "Development",
          description: "blocked detail",
        },
        {
          ...common,
          type: "unresolved_risk" as const,
          stageName: "Testing",
          description: "risk detail",
        },
        {
          ...common,
          type: "unbacked_mark" as const,
          mark: "red" as const,
        },
      ],
    };

    const { kpi, blockedAtRisk } = mapWeeklyDashboardData({ weeklyReport });

    expect(blockedAtRisk).toHaveLength(2);
    expect([kpi.blockedCount, kpi.atRiskCount]).toEqual([1, 1]);
    // The list says the same about drafts as the card that counts it.
    expect(blockedAtRisk.map((item) => item.includesDrafts)).toEqual([
      kpi.includesDrafts,
      kpi.includesDrafts,
    ]);
    expect(kpi.issueProductCount).toBe(1);
    expect(kpi.markedProductCount).toBe(1);
  });

  it.each([
    ["submitted", false],
    ["draft", true],
  ] as const)("says whether a %s section brings drafts into the counts", (status, expected) => {
    const { kpi } = mapWeeklyDashboardData({
      weeklyReport: queueReport([
        queueSection(queueLeadId(1), "Alex Lead", "submitted"),
        queueSection(queueLeadId(2), "Dana Lead", status),
      ]),
    });

    expect(kpi.includesDrafts).toBe(expected);
  });
});

describe("dashboard lead queue", () => {
  it("notes a mark on the card of its exact product and lists no mark by itself", () => {
    const firstProductId = "50000000-0000-4000-8000-000000000001";
    const secondProductId = "50000000-0000-4000-8000-000000000002";
    const sharedProductName = "Platform";
    const weeklyReport = {
      ...queueReport([]),
      escalations: [
        {
          type: "blocked" as const,
          productId: firstProductId,
          productName: sharedProductName,
          stageName: "Development",
          authorId: queueLeadId(1),
          leadName: "Alex Lead",
          description: "Concrete first-product blocker",
        },
        {
          type: "unbacked_mark" as const,
          mark: "red" as const,
          productId: firstProductId,
          productName: sharedProductName,
          authorId: queueLeadId(1),
          leadName: "Alex Lead",
        },
        {
          type: "unbacked_mark" as const,
          mark: "yellow" as const,
          productId: secondProductId,
          productName: sharedProductName,
          authorId: queueLeadId(2),
          leadName: "Alex Lead",
        },
      ],
    };

    expect(
      mapWeeklyDashboardData({ weeklyReport }).blockedAtRisk.map(
        ({ productId, stage, severity, unbackedMark, description }) => ({
          productId,
          stage,
          severity,
          unbackedMark,
          description,
        }),
      ),
    ).toEqual([
      {
        productId: firstProductId,
        stage: "Development",
        severity: "blocked",
        unbackedMark: "red",
        description: "Concrete first-product blocker",
      },
    ]);
  });

  it("counts a prioritized product item as one record and one priority", () => {
    const row = queueReviewRow(queueLeadId(1), "Priya Priority");
    const section = reportSectionReadModelSchema.parse({
      ...queueSection(row.leadId, row.leadName, "draft"),
      projects: [
        {
          projectId: "40000000-0000-4000-8000-000000000001",
          projectName: "Priority product",
          trafficLight: null,
          ownedStages: [],
          stageSet: [],
          ownerGroupId: null,
        },
      ],
      items: [
        {
          id: "40000000-0000-4000-8000-000000000002",
          projectId: "40000000-0000-4000-8000-000000000001",
          activityId: null,
          type: "current",
          text: "One prioritized product item",
          tag: "priority",
          workflowStatus: "done",
          carriedOver: false,
          priorityRank: 1,
          stageNames: ["Planning"],
        },
      ],
    });
    const mapped = mapReviewDashboardData({
      review: [row],
      weeklyReport: queueReport([section]),
      now: QUEUE_NOW,
    });
    const lead = expectDefined(mapped.leads[0]);

    expect(lead).toMatchObject({
      reportContentCount: 1,
      currentItemCount: 1,
      priorityCount: 1,
      activityCount: 0,
    });
    expect(contentSummary(lead)).toBe("1 record");
  });

  it("keeps a co-author's blocker of a shared product off the other lead's row", () => {
    const productId = "40000000-0000-4000-8000-000000000001";
    const healthy = queueReviewRow(queueLeadId(1), "Holly Healthy");
    const blocked = queueReviewRow(queueLeadId(2), "Blake Blocked");
    const section = (row: typeof healthy, trafficLight: "green" | "red") => ({
      ...queueSection(row.leadId, row.leadName, "submitted"),
      projects: [
        {
          projectId: productId,
          projectName: "Shared product",
          trafficLight,
          ownedStages: [],
          stageSet: [],
          ownerGroupId: null,
        },
      ],
    });
    const mapped = mapReviewDashboardData({
      review: [healthy, blocked],
      weeklyReport: {
        ...queueReport([section(healthy, "green"), section(blocked, "red")]),
        portfolioOverview: [
          {
            productId,
            productName: "Shared product",
            worstStatus: "red",
            stageCount: 1,
            leadIds: [healthy.leadId, blocked.leadId],
            leadNames: [healthy.leadName, blocked.leadName],
          },
        ],
      },
      now: QUEUE_NOW,
    });

    expect(
      Object.fromEntries(mapped.leads.map(({ id, attentionLabel }) => [id, attentionLabel])),
    ).toEqual({ [healthy.leadId]: "On track", [blocked.leadId]: "Blocked" });
  });

  it("joins scoped identity, weekly review state, and activity freshness once", () => {
    const missingId = queueLeadId(1);
    const draft = queueReviewRow(queueLeadId(2), "Dana Draft");
    const submitted = queueReviewRow(queueLeadId(3), "Riley Review");
    const mapped = mapReviewDashboardData({
      review: [draft, submitted],
      weeklyReport: queueReport([
        queueSection(draft.leadId, draft.leadName, "draft"),
        queueSection(submitted.leadId, submitted.leadName, {
          status: "submitted",
          canReview: true,
          reviews: [queueVerdict("approved", false)],
        }),
      ]),
      activity: queueActivity([
        {
          ...queueActivityRow(missingId, "Nora No Section"),
          reportSectionId: null,
        },
        queueActivityRow(draft.leadId, draft.leadName, {
          content: 2,
          lastEditAt: new Date("2026-07-16T11:30:00.000Z"),
        }),
        queueActivityRow(submitted.leadId, submitted.leadName, {
          content: 1,
          lastEditAt: new Date("2026-07-16T10:00:00.000Z"),
          status: "submitted",
        }),
      ]),
      now: QUEUE_NOW,
    });

    expect(new Set(mapped.leads.map((lead) => lead.id)).size).toBe(3);
    expect(mapped.leads.find((lead) => lead.id === draft.leadId)).toMatchObject({
      status: "draft",
      lastEditAt: new Date("2026-07-16T11:30:00.000Z"),
      reviewLabel: "Not reviewed",
      reminderRuleId: "a0000000-0000-4000-a000-000000000600",
      actions: { canOpen: true, canRemind: true },
    });
    expect(mapped.leads.find((lead) => lead.id === submitted.leadId)).toMatchObject({
      reviewLabel: "Awaiting review",
      actions: { canReview: true, canRequestChanges: true, canRevoke: true },
    });
    expect(mapped.pendingLeads).toEqual(["Nora N.S."]);
  });

  it("offers no reminder action without an active deadline rule", () => {
    const row = queueReviewRow(queueLeadId(1), "Dana Draft");
    const weeklyReport = {
      ...queueReport([queueSection(row.leadId, row.leadName, "draft")]),
      activeDeadlineReminderRuleId: null,
    };
    const mapped = mapReviewDashboardData({
      review: [row],
      weeklyReport,
      activity: queueActivity([queueActivityRow(row.leadId, row.leadName, { content: 1 })]),
      now: QUEUE_NOW,
    });

    expect(mapped.leads[0]).toMatchObject({
      reminderRuleId: null,
      actions: { canRemind: false },
    });
  });

  it("orders action-needed, stale, active, and completed rows with name ties", () => {
    const rows = [
      queueReviewRow(queueLeadId(1), "Zoe Changes"),
      queueReviewRow(queueLeadId(2), "Amy Review"),
      queueReviewRow(queueLeadId(3), "Sam Stale"),
      queueReviewRow(queueLeadId(4), "Alex Active"),
      queueReviewRow(queueLeadId(5), "Pat Approved"),
    ] as const;
    const sections = [
      queueSection(rows[0].leadId, rows[0].leadName, {
        status: "draft",
        canReview: true,
        reviews: [queueVerdict("changes_requested")],
      }),
      queueSection(rows[1].leadId, rows[1].leadName, { status: "submitted", canReview: true }),
      queueSection(rows[2].leadId, rows[2].leadName, "draft"),
      queueSection(rows[3].leadId, rows[3].leadName, "draft"),
      queueSection(rows[4].leadId, rows[4].leadName, {
        status: "submitted",
        canReview: true,
        reviews: [queueVerdict("approved")],
      }),
    ];
    const activityRows = rows.map((row, index) =>
      queueActivityRow(row.leadId, row.leadName, {
        content: 1,
        lastEditAt:
          index === 2 ? new Date("2026-07-14T08:00:00.000Z") : new Date("2026-07-16T11:00:00.000Z"),
        ...(index === 1 || index === 4 ? { status: "submitted" } : {}),
      }),
    );
    const mapped = mapReviewDashboardData({
      review: rows,
      weeklyReport: queueReport(sections),
      activity: queueActivity(activityRows),
      now: QUEUE_NOW,
    });

    expect(mapped.leads.map((lead) => [lead.name, lead.priority])).toEqual([
      ["Amy R.", "action-needed"],
      ["Zoe C.", "action-needed"],
      ["Sam S.", "stale"],
      ["Alex A.", "active"],
      ["Pat A.", "complete"],
    ]);
  });

  it("keeps published rows read-only while preserving content navigation", () => {
    const row = queueReviewRow(queueLeadId(1), "Parker Published");
    const noSection = queueReviewRow(queueLeadId(2), "Nora NoSection");
    const mapped = mapReviewDashboardData({
      review: [],
      weeklyReport: queueReport(
        [
          {
            ...queueSection(row.leadId, row.leadName, { status: "submitted", canReview: true }),
            items: [
              {
                type: "current",
                text: "Published item",
                tag: "",
                workflowStatus: "done",
                carriedOver: false,
                projectId: null,
                stageNames: [],
              },
            ],
          },
        ],
        "published",
        2,
      ),
      activity: queueActivity(
        [
          queueActivityRow(row.leadId, row.leadName, { status: "submitted" }),
          {
            ...queueActivityRow(noSection.leadId, noSection.leadName),
            reportSectionId: null,
          },
        ],
        "published",
      ),
      now: QUEUE_NOW,
    });

    const publishedRow = mapped.leads.find((lead) => lead.id === row.leadId);
    const noSectionRow = mapped.leads.find((lead) => lead.id === noSection.leadId);
    expect(publishedRow?.actions).toEqual({
      canOpen: true,
      canRemind: false,
      canReview: false,
      canRequestChanges: false,
      canRevoke: false,
    });
    expect(mapped.leads).toHaveLength(2);
    expect(noSectionRow).toMatchObject({
      id: noSection.leadId,
      name: "Nora N.",
    });
    expect(noSectionRow?.actions).toEqual({
      canOpen: false,
      canRemind: false,
      canReview: false,
      canRequestChanges: false,
      canRevoke: false,
    });
  });

  it("renders weekly section rows before review and activity resolve, hiding group progress", () => {
    const row = queueReviewRow(queueLeadId(1), "Wendy Weekly");
    const mapped = mapReviewDashboardData({
      weeklyReport: queueReport([queueSection(row.leadId, row.leadName, "submitted")]),
      now: QUEUE_NOW,
    });

    expect(mapped.leads).toHaveLength(1);
    expect(mapped.leads[0]).toMatchObject({
      id: row.leadId,
      name: "Wendy W.",
      status: "submitted",
      signal: "no-signal",
      requestsReopen: false,
      deadlinePassed: false,
    });
    expect(mapped.groupProgress).toBeNull();
  });

  it("reports group progress once review and activity data have arrived", () => {
    const row = queueReviewRow(queueLeadId(1), "Wendy Weekly");
    const mapped = mapReviewDashboardData({
      review: [],
      weeklyReport: queueReport([queueSection(row.leadId, row.leadName, "submitted")]),
      activity: queueActivity([]),
      now: QUEUE_NOW,
    });

    expect(mapped.groupProgress).toEqual({ submitted: 1, total: 1 });
  });

  it("marks a reporter with a pending reopen request and leaves others unmarked", () => {
    const reopened = queueReviewRow(queueLeadId(1), "Rita Reopen");
    const calm = queueReviewRow(queueLeadId(2), "Calm Lead");
    const mapped = mapReviewDashboardData({
      review: [reopened, calm],
      weeklyReport: queueReport([
        queueSection(reopened.leadId, reopened.leadName, "submitted"),
        queueSection(calm.leadId, calm.leadName, "draft"),
      ]),
      pendingReopenLeadIds: new Set([reopened.leadId]),
      now: QUEUE_NOW,
    });

    expect(
      mapped.leads.map(({ name, requestsReopen }) => ({
        name,
        requestsReopen,
      })),
    ).toEqual([
      { name: "Calm L.", requestsReopen: false },
      { name: "Rita R.", requestsReopen: true },
    ]);
  });

  it("marks the deadline as passed only for unsubmitted rows after the deadline", () => {
    const before = new Date("2026-07-17T14:59:00.000Z");
    const after = new Date("2026-07-17T15:01:00.000Z");
    const draft = queueReviewRow(queueLeadId(1), "Dana Draft");
    const submitted = queueReviewRow(queueLeadId(2), "Sam Submitted");
    const weeklyReport = queueReport([
      queueSection(draft.leadId, draft.leadName, "draft"),
      queueSection(submitted.leadId, submitted.leadName, "submitted"),
    ]);
    const mappedAt = (now: Date) =>
      mapReviewDashboardData({
        review: [draft, submitted],
        weeklyReport,
        now,
      }).leads.map(({ name, deadlinePassed }) => ({ name, deadlinePassed }));

    expect(mappedAt(before)).toEqual([
      { name: "Dana D.", deadlinePassed: false },
      { name: "Sam S.", deadlinePassed: false },
    ]);
    expect(mappedAt(after)).toEqual([
      { name: "Dana D.", deadlinePassed: true },
      { name: "Sam S.", deadlinePassed: false },
    ]);
  });

  it("does not mark a passed deadline on a published period", () => {
    const after = new Date("2026-07-17T15:01:00.000Z");
    const draft = queueReviewRow(queueLeadId(1), "Dana Draft");
    const mapped = mapReviewDashboardData({
      review: [draft],
      weeklyReport: queueReport([queueSection(draft.leadId, draft.leadName, "draft")], "published"),
      now: after,
    });

    expect(mapped.leads[0]?.deadlinePassed).toBe(false);
  });

  it("counts the days a missing report sits past the deadline and a late one arrived by", () => {
    // Finding 13-O-2: missed versus late, with a day gradation, not one flat mark.
    const draft = queueReviewRow(queueLeadId(1), "Mia Missed");
    const late = queueReviewRow(queueLeadId(2), "Lena Late");
    const weeklyReport = queueReport([
      queueSection(draft.leadId, draft.leadName, "draft"),
      {
        ...queueSection(late.leadId, late.leadName, "submitted"),
        submittedAt: new Date("2026-07-18T16:00:00.000Z"), // 25 h past the deadline
      },
    ]);

    const justPast = mapReviewDashboardData({
      review: [draft, late],
      weeklyReport,
      now: new Date("2026-07-17T15:30:00.000Z"),
    }).leads;
    expect(justPast.find((lead) => lead.id === draft.leadId)).toMatchObject({
      deadlinePassed: true,
      missedDays: 1,
      lateDays: null,
    });

    const twoDaysOn = mapReviewDashboardData({
      review: [draft, late],
      weeklyReport,
      now: new Date("2026-07-19T15:30:00.000Z"),
    }).leads;
    expect(twoDaysOn.find((lead) => lead.id === draft.leadId)).toMatchObject({
      deadlinePassed: true,
      missedDays: 2,
      lateDays: null,
    });
    expect(twoDaysOn.find((lead) => lead.id === late.leadId)).toMatchObject({
      deadlinePassed: false,
      missedDays: null,
      lateDays: 2,
    });
  });

  it("keeps lateness counters null while the deadline is ahead", () => {
    const draft = queueReviewRow(queueLeadId(1), "Nina On-time");
    const mapped = mapReviewDashboardData({
      review: [draft],
      weeklyReport: queueReport([queueSection(draft.leadId, draft.leadName, "draft")]),
      now: QUEUE_NOW,
    });

    expect(mapped.leads[0]).toMatchObject({
      deadlinePassed: false,
      missedDays: null,
      lateDays: null,
    });
  });

  it("labels the worst product signal on the lead row", () => {
    const productId = "40000000-0000-4000-8000-000000000001";
    const row = queueReviewRow(queueLeadId(1), "Blake Blocked");
    const section = {
      ...queueSection(row.leadId, row.leadName, "draft"),
      projects: [
        {
          projectId: productId,
          projectName: "Platform",
          trafficLight: "red" as const,
          ownedStages: [],
          stageSet: [],
          ownerGroupId: null,
        },
      ],
    };
    const mapped = mapReviewDashboardData({
      review: [row],
      weeklyReport: queueReport([section]),
      now: QUEUE_NOW,
    });

    expect(mapped.leads[0]?.signal).toBe("blocked");
  });
});
