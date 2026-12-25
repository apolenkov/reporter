import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { type LeadInfo, mapReviewDashboardData } from "../../model/dashboard";
import {
  QUEUE_NOW,
  queueActivity,
  queueActivityRow,
  queueLeadId,
  queueReport,
  queueReviewRow,
  queueSection,
} from "../../model/dashboard-queue.fixtures";
import { LeadAttentionNotes } from "./lead-attention-badges";

function lead(overrides: Partial<LeadInfo> = {}): LeadInfo {
  return {
    id: "20000000-0000-4000-8000-000000000001",
    initials: "AL",
    name: "Alice Lead",
    role: "lead",
    status: "draft",
    trafficLights: [],
    signal: "no-signal",
    requestsReopen: false,
    deadlinePassed: false,
    missedDays: null,
    lateDays: null,
    lastEditAt: null,
    submittedAt: null,
    isStale: false,
    isCurrentUser: false,
    reviews: [],
    reviewState: "none",
    reviewLabel: "Not reviewed",
    attentionLabel: "No status",
    markedProducts: [],
    reminderRuleId: null,
    actions: {
      canOpen: false,
      canRemind: false,
      canReview: false,
      canRequestChanges: false,
      canRevoke: false,
    },
    priority: "active",
    ...overrides,
  };
}

function renderNotes(overrides: Partial<LeadInfo>): void {
  render(<LeadAttentionNotes lead={lead(overrides)} />);
}

describe("LeadAttentionNotes lateness", () => {
  it("names the missed days for a section still missing after the deadline", () => {
    renderNotes({ deadlinePassed: true, missedDays: 1 });
    expect(screen.getByText("Missed by 1 day")).toHaveAttribute(
      "data-attention",
      "deadline-passed",
    );
  });

  it("graduates a longer gap in whole days", () => {
    renderNotes({ deadlinePassed: true, missedDays: 5 });
    expect(screen.getByText("Missed by 5 days")).toBeInTheDocument();
  });

  it("says late, not missed, for a submission that arrived after the deadline", () => {
    renderNotes({ lateDays: 2 });
    expect(screen.getByText("Submitted 2 days late")).toHaveAttribute(
      "data-attention",
      "late-submission",
    );
  });

  it("stays silent while the deadline is ahead", () => {
    renderNotes({});
    expect(screen.queryByText(/Missed|late/iu)).toBeNull();
  });
});

describe("dashboard lead lateness", () => {
  it("counts the days a missing report sits past the deadline and a late one arrived by", () => {
    // Missed versus late, with a day gradation, not one flat mark.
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
      missedDays: 3,
      lateDays: null,
    });
    expect(twoDaysOn.find((lead) => lead.id === late.leadId)).toMatchObject({
      deadlinePassed: false,
      missedDays: null,
      lateDays: 2,
    });
  });

  it("counts a started day the same way for a missing and a late report", () => {
    const draft = queueReviewRow(queueLeadId(1), "Mia Missed");
    const late = queueReviewRow(queueLeadId(2), "Lena Late");
    const moment = new Date("2026-07-18T16:00:00.000Z"); // 25 h past the deadline
    const mapped = mapReviewDashboardData({
      review: [draft, late],
      weeklyReport: queueReport([
        queueSection(draft.leadId, draft.leadName, "draft"),
        { ...queueSection(late.leadId, late.leadName, "submitted"), submittedAt: moment },
      ]),
      now: moment,
    }).leads;

    expect(mapped.find((lead) => lead.id === draft.leadId)).toMatchObject({
      missedDays: 2,
      lateDays: null,
    });
    expect(mapped.find((lead) => lead.id === late.leadId)).toMatchObject({
      missedDays: null,
      lateDays: 2,
    });
  });

  it.each(["reopened", "published"] as const)(
    "counts no days in a %s period, whose submission times say nothing",
    (periodStatus) => {
      const draft = queueReviewRow(queueLeadId(1), "Rita Returned");
      const resent = queueReviewRow(queueLeadId(2), "Sam Resent");
      const mapped = mapReviewDashboardData({
        review: [draft, resent],
        weeklyReport: {
          ...queueReport([
            queueSection(draft.leadId, draft.leadName, "draft"),
            {
              ...queueSection(resent.leadId, resent.leadName, "submitted"),
              submittedAt: new Date("2026-07-19T10:00:00.000Z"),
            },
          ]),
          periodStatus,
        },
        now: new Date("2026-07-19T15:30:00.000Z"),
      }).leads;

      expect(mapped).toHaveLength(2);
      for (const lead of mapped) {
        expect(lead).toMatchObject({ missedDays: null, lateDays: null });
      }
    },
  );

  it("counts no days for a section that was sent back to draft", () => {
    const draft = queueReviewRow(queueLeadId(1), "Rita Returned");
    const resent = queueReviewRow(queueLeadId(2), "Sam Resent");
    const submittedAt = new Date("2026-07-19T10:00:00.000Z");
    const mapped = mapReviewDashboardData({
      review: [draft, resent],
      weeklyReport: queueReport([
        queueSection(draft.leadId, draft.leadName, "draft"),
        { ...queueSection(resent.leadId, resent.leadName, "submitted"), submittedAt },
      ]),
      activity: queueActivity([
        { ...queueActivityRow(draft.leadId, draft.leadName), returned: true },
        {
          ...queueActivityRow(resent.leadId, resent.leadName, { status: "submitted" }),
          submittedAt,
          returned: true,
        },
      ]),
      now: new Date("2026-07-19T15:30:00.000Z"),
    }).leads;

    expect(mapped).toHaveLength(2);
    for (const lead of mapped) {
      expect(lead).toMatchObject({ missedDays: null, lateDays: null });
    }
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
});
