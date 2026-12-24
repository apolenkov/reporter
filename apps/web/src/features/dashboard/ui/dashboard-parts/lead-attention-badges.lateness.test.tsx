import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { LeadInfo } from "../../model/dashboard";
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

describe("LeadAttentionNotes lateness (finding 13-O-2)", () => {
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
